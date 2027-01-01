"""Turns data/buildings.json.gz into per-cell files the phone can mesh quickly.
usage: python3 tools/buildings_data.py [repo sw-london-bus dir]     (needs shapely, numpy; rerun after game/data/terrain.* changes)
Works out: bodies (stacked and stepped parts), roof planes with real heights, wall tops under gables, party walls, which walls face which
street, shops, era and finish shared along a terrace, chimneys, ground level. Output: game/data/buildings/<cx>_<cy>.json.gz and fronts.json.gz.

Also reads tools/survey/lidar.json.gz (tools/buildings_lidar.py: footprints the source lacks, slope test) and data/survey/roofs.json.gz (measured eaves, ridge and form along the R68).

Cell file: {b:[body...]}; lengths in dm, x and y from the cell's south-west corner, z above the body's ground level z0.
body = [style, wall, roof, seed, z0_cm, bottom, base, eaves, storeys, flags, walls, roofs, ridges, chimneys, group seed or landmark name, shop number]
 walls = [x0,y0,x1,y1,code,from,kerb,profile...] ring order, outside on the right-hand side; code 1 blank, 2 back or side, 3 street, 4 street on a bus route
         (hidden party walls are left out); profile = [t0..100,z,...] only when the top is not level
 roofs = [x,y,z,...] per plane; ridges = [x0,y0,z0,x1,y1,z1]; chimneys = [x,y,z,heading_deg,pots]
 flags: 1 shop, 2 end of terrace or semi, 4 in a terrace, 8 flat roof, 16 upper part of another body, 32 rear part, 64 roof made of overlapping wings
 two more items: overrides for the mesher (or 0), and the plot in front [metres from the front wall to the back of the footway x 10, height of the footway above z0 in cm, start and end of the gap in the garden wall along the front wall (-1, -1: there is no wall yet), and on a slope the ground at the start and end of the wall and at the footway in front of them, cm above z0]; flag 64 adds the outline [[x,y]...]

OVERRIDES  three sources, later ones win field by field: tools/survey/overrides_*.json (2019 street photographs; for one building in two files the higher confidence counts),
 tools/buildings_detail.json (what a camera view showed that the survey could not say) and tools/buildings_overrides.json (corrections by hand). Each is a list of facts read from photographs. Every field is optional except "at" (or "id").
 at        [x, y] any point inside the footprint, world metres.   id  "x_y", the id printed by  tools/buildings_data.py --list  (tools/buildings_r68.json)
 to        [x, y] a second point: the entry applies to every building whose centre is within 9 m of the line from at to to (a terrace)
 note      free text, e.g. which photo it came from
 style     victorian | edwardian | thirties | postwar | parade | modern | shed | plain
 storeys   number of full floors;  eaves  height of the eaves in metres (default from storeys);  floor  height of the ground floor above the path, metres
 wall      stock | red | orange | brown | render | pebble | rag | concrete | ashlar;   wallColour "#rrggbb" as it looks in daylight
 upperWall {"from": 1, "wall": "render", "wallColour": "#e8e2d0"} another finish from that floor up ("tile" = hung clay tile)
 roof      slate | clay | felt;  roofType gable | hip | flat | keep;  ridge along | across (the street);  pitch degrees;  parapet metres (0 = none)
 windows   {"type": sash11|sash22|sash66|edwardian|casement|upvc|modern|steel|leaded, "colour": "#..", "w": m, "h": m, "lintel": none|stone|brick|surround|soldier, "sill": m above the floor}
 floors    [[...], ...] one list per floor from the ground up: a number (evenly spaced) or windows [at 0..1 from the left seen from the street, width m, height m, sill m, type]
 bays      [{"at": 0..1, "w": m, "floors": n, "kind": "cant|square|round", "gable": true}]
 door      {"at": 0..1, "colour": "#..", "porch": "recess|hood|canopy|columns|none", "type": "panel|thirties|modern", "steps": n}
 trim      "#.." stonework or painted dressings;  joinery "#.." frames, bargeboards;  quoins true;  band true (string course)
 dormers   {"front": n, "rear": n, "kind": "gable|box"};  rooflights n;  chimneys n (0 = none);  pots n
 shopfront false | [{"name": "...from signs.json", "kind": n}, ...] one per unit left to right
 mansard   {"h": m, "in": m, "flank": true}  steep slopes on the open sides with a hidden flat top;  atticWindows [at...] or atticEvery m, atticKind flat|gable;  zinc true
 gables    [{"at", "w", "up": wall above the eaves, "rise", "shape": tri|clip|round|shaped, "cap": stone|wood, "capColour", "wall", "wallColour", "win": [n, w, h, height above the eaves], "panel": "#..", "proj": m}]
 worldGables the same with "p": [x, y] on any wall;  bays also take "from": first floor of an oriel, "colour", "panel", "gableWall", "top": "pediment"
 cornice, piers, finials, parapetColour, bandColour "#..";  render_band ["#..", height];  centre {"from", "to", "wall", "wallColour"};  turret {"at", "r", "h"};  tower {"at", "w", "h", "wall"}
 heads "round" or "round1" (first floor only);  timber "#..";  basement 1;  roofColour "#..";  dormers.w m, dormers.kind gable|box|round;  front_wall [[x, y], [x, y]] the wall that floors, bays and door describe;  maxrise m;  rim false = a plain gable or hip even over a deep or notched outline (otherwise such a roof gets a hidden flat top)
 arch      "#.." stone porch with an arched opening and steps;  strip {"colour", "sill", "h"} unbroken row of upper windows;  gallery [{"p": [x, y] on the wall, "from", "to", "wrapL", "wrapR"}] timber gallery;  overhang m (eaves)
 yard      "hoarding" (black boards with posters, open behind) or "glass" (low brick wall with a glass screen and a white cube);  rail true (balustrade round a flat roof);  shopTo 0..1 (the shopfront stops there)
 veranda   {"from", "to", "d": depth, "y0": height at the edge, "y1": at the wall, "posts": n, "colour"};  sides [{"wall": [[x, y], [x, y]], "floors", "bays", "door"}] other elevations
 decks     {"every": m along the front, "w", "d", "from", "colour"} stacks of solid-fronted balconies;  upperWall also takes "y": the height in metres where the finish changes
 wharf     {"brick", "d"} render towers with a brick middle and railed decks;  monos [{"q": [4 world points, low edge first], "z0", "z1"}] single-pitch metal roofs over a glazed storey
 fins      {"every", "w": glass width m, "sill", "top", "colour", "panel"} tall strips of glass from the first floor up on every street wall of a parade;  colonnade {"every", "kind": "col|arch", "y", "colour"};  canopy {"y", "h", "d", "colour"} on every street wall
 belfry    {"p": [x, y], "w", "h", "a": turn, "colour": stone} a church: a square tower with pinnacles at p, and pointed windows with buttresses along the walls
 rose      {"at", "y", "r", "colour": stone, "door": "#.."} a church front: a round window with tracery in a pointed stone arch, over a pair of pointed doors
 fascia    {"y", "h", "colour"} a plain painted band round every street wall, as over the ground floor of a pub
 agent     1: an estate agent's board on the upper wall
 stack     {"h": metres above the ridge, "colour", "wall": wall kind, red brick if left out} chimney stacks of a known height
 gutter    "#.." colour of the gutter;  atticShort m: also slopes of a mansard from this length on get attic windows (normally from 3.6)
 atticSize [width, height, n windows, width of each] of the attic windows, with painted cheeks;  atticNot [east, north]: none on the slope that faces this way;  ao, ad m: how far an awning comes forward and drops;  fd m: height of the shop sign, and the sides of a corner shop get the awning too
 stackAt   [[x, y, height of the roof there, heading_deg, pots], ...] the stacks of this house, in place of the guessed ones
 gableBoards "#.." horizontal painted boards on the gable ends that face no street
 deco      {"colour", "stripes": n} deep bands between the rows of windows on every street wall;  stripes: striped piers between n shop units
 dado      {"h", "colour", "arches": [{"at", "w", "h"}] blind arches} tiles or paint below the windows of every street wall;  rails [{"at", "w", "d", "from"}] curved balconies with iron rails;  balustrade {"from", "to", "colour"} over part of the front;  lantern {"at", "d", "r", "h", "y", "colour"} an eight-sided louvred turret on the roof
 inn       {"name": place in signs.json, "board", "letters", "y": the name on every street wall longer than 5 m, "hang": [share of the front, height] a painted sign, "icon"} a public house without a shopfront
 timber2   "#.." upright timbers on the second floor only;  windows.w also sets the evenly spaced upper windows of a parade
 bays "panelWall": brick kind of the apron (colour from "panel");  sides "finish": wall kind of that elevation;  gables "studs" "#..": timber framing, "low": height where the gable's wall starts, "depth" m of its roof
 Entries with "op" (only in buildings_detail.json) change footprints first: drop, or cut along "line": the piece to its right ("left": to its left) becomes building "new"; "shop": true = one-storey shop, "h" metres high, in front of a set-back house
 front     {"boundary": "wall|wallhedge|hedge|wallrail|fence|laurel|open", "drive": true, "path": true, "surface": "block|gravel|tarmac|slab"}   "depth": metres from wall to footway at most   (boundary is passed on in fronts.json.gz)"""
import shapely, sys, os, re, glob, json, gzip, math, collections, zlib, numpy as np
from shapely.geometry import box, Polygon, LineString, Point, MultiPolygon, MultiPoint
from shapely.ops import unary_union
from shapely.strtree import STRtree
from shapely import set_precision
LIST = '--list' in sys.argv; QUICK = '--r68' in sys.argv; sys.argv = [a for a in sys.argv if a[:2] != '--']   # --r68 rebakes only the cells along the R68 from Teddington to Twickenham
ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
rd = lambda p: json.load(gzip.open(os.path.join(ROOT, p)))
B = rd('data/buildings.json.gz'); R = rd('data/roads.json.gz'); SF = rd('data/surface.json.gz'); RT = rd('data/routes.json.gz')
# footprints that OpenStreetMap has and the source lacks, measured by tools/buildings_lidar.py; put after the others, so the source's places in a cell stay as they are
_f = os.path.join(ROOT, 'tools/survey/lidar.json.gz'); LASER = json.load(gzip.open(_f)) if os.path.exists(_f) else {'missing': [], 'slopes': {}}; ADDED = set()
# footprints along the 33 in Barnes, which the source has none of; "shop" marks the ones the map calls shops
_g = os.path.join(ROOT, 'tools/survey/lidar_barnes.json.gz')
if os.path.exists(_g): LASER['missing'] += json.load(gzip.open(_g))['missing']
# houses that stand in the laser heights and the aerial photographs, but in neither map: outlines traced from the laser heights beside the 285, 33 and R68
_h = os.path.join(ROOT, 'tools/survey/lidar_gaps.json.gz')
if os.path.exists(_h): LASER['missing'] += json.load(gzip.open(_h))['missing']
def evenpairs(M):                                             # joined houses of like size whose laser tops are nearly the same get one height and one roof: the noise in a single roof made the halves of a pair two and three floors high
    H = [(b['parts'][0], Polygon([(r[i] / 10, r[i + 1] / 10) for i in range(0, len(r), 2)]).buffer(0)) for b in M for r in [b['parts'][0][9]] if len(b['parts']) == 1 and b['src'] == 'laser' and len(r) >= 6]; H = [h for h in H if 38 < h[1].area < 330]; t = STRtree([q for _, q in H]); N = {}; n = 0
    for i, (p, q) in enumerate(H): N[i] = [int(j) for j in t.query(q.buffer(.3)) if j != i and q.buffer(.25).intersection(H[j][1].buffer(.25)).area > 1.5 and max(q.area, H[j][1].area) < 1.45 * min(q.area, H[j][1].area) and abs(p[1] - H[j][0][1]) <= 16]
    new = {}
    for i, J in N.items():
        if not J: continue
        g = [H[i][0]] + [H[j][0] for j in J]; pit = [p for p in g if p[2] and p[3] >= 10]; o = H[i][0]
        if not pit: new[i] = (int(np.median([p[1] for p in g])),) + tuple(o[2:7]); continue
        d = o if o in pit else pit[0]; new[i] = (int(round(np.mean([p[1] for p in g]))), d[2], int(round(np.mean([min(p[3], 45) for p in pit]))), o[4] if o in pit else d[4], d[5], d[6])
    for i, v in new.items(): n += abs(H[i][0][1] - H[i][0][3] - v[0] + v[2]) > 12; H[i][0][1:7] = list(v)
    print('joined houses evened', len(new), 'by more than 1.2 m at the eaves', n)
evenpairs(LASER['missing'])
SHOPSRC = set()
NOTTHERE = {'w981521808'}                                    # forecourt block that the street photographs do not show
for _b in (b for b in LASER['missing'] if b['id'] not in NOTTHERE): _c = B['cells'].setdefault(_b['cell'], []); SHOPSRC.update({(_b['cell'], len(_c))} if _b.get('shop') else ()); ADDED.add((_b['cell'], len(_c))); _c.append(_b['parts'])
print('added from OpenStreetMap', len(ADDED))
# buildings another module draws instead (tools/survey/riverside_hide.json): [x, y], a world point inside each one. An index would not do: places in the baked cells move with every bake
_hide = os.path.join(ROOT, 'tools/survey/riverside_hide.json'); HIDE = json.load(open(_hide)) if os.path.exists(_hide) else []; _n = []
_bad = [q for q in HIDE if isinstance(q, str)]
if _bad: print('hide list: %d entries are "cell:index" and are NOT applied; give [x, y] points instead' % len(_bad))
for _x, _y in (q for q in HIDE if not isinstance(q, str)):
    _m = [(c, i) for c in {'%d_%d' % ((_x + a) // 250, (_y + b) // 250) for a in (-60, 0, 60) for b in (-60, 0, 60)} for i, bs in enumerate(B['cells'].get(c, [])) if any(len(q[9]) >= 6 and Polygon([(q[9][k] / 10, q[9][k + 1] / 10) for k in range(0, len(q[9]), 2)]).buffer(0).contains(Point(_x, _y)) for q in bs)]
    if not _m: print('hide list: no building at', _x, _y)
    for c, i in _m: B['cells'][c][i] = []; _n.append((c, i))                # emptied, not removed
if HIDE: print('hidden for the riverside', len(_n), 'of', len(HIDE))
if QUICK:
    _l = rd('game/data/drives.json.gz')['R68-in']['line']; _g = LineString([(_l[i] / 10, _l[i + 1] / 10) for i in range(0, len(_l), 2)]); _p = [_g.interpolate(s_) for s_ in range(3800, 9000, 20)]
    KEEP = {'%d_%d' % ((p.x + a) // 250, (p.y + b) // 250) for p in _p for a in (-90, 0, 90) for b in (-90, 0, 90)}; near = {'%d_%d' % (int(k.split('_')[0]) + i, int(k.split('_')[1]) + j) for k in KEEP for i in (-1, 0, 1) for j in (-1, 0, 1)}; B['cells'] = {k: v for k, v in B['cells'].items() if k in near}
OUT = os.environ.get('BUILDINGS_OUT') or os.path.join(ROOT, 'game/data/buildings'); os.makedirs(OUT, exist_ok=True)
tj = json.load(open(os.path.join(ROOT, 'game/data/terrain.json'))); T = np.frombuffer(gzip.open(os.path.join(ROOT, 'game/data/terrain.i16.gz')).read(), '<i2').reshape(tj['height'], tj['width'])
def height(x, y):
    u = min(max((x - tj['x0']) / tj['step'], 0), tj['width'] - 1.001); v = min(max((tj['y1'] - y) / tj['step'], 0), tj['height'] - 1.001); i, j = int(u), int(v); a, b = u - i, v - j
    return ((T[j, i] * (1 - a) + T[j, i + 1] * a) * (1 - b) + (T[j + 1, i] * (1 - a) + T[j + 1, i + 1] * a) * b) * tj['scale']
pts = lambda r: [(r[i] / 10, r[i + 1] / 10) for i in range(0, len(r), 2)]
VIC, EDW, THIRTIES, POSTWAR, PARADE, MODERN, SHED, PLAIN = range(8)
STOCK, RED, ORANGE, BROWN, RENDER, PEBBLE, RAG, SLATE, CLAY, FELT, CONC, ASHLAR = range(12)

# ---- streets
RL = []; RN = []; RC = []
for l in R['links']:
    t = R['tags'][l[3]]; hw = t.get('highway')
    if hw in ('footway', 'track', 'path', 'cycleway', 'steps') or len(l[4]) < 4: continue
    RL.append(LineString(pts(l[4]))); RN.append(t.get('name', '')); RC.append(hw)
rt = STRtree(RL)
BACK = [hw == 'service' for hw in RC]                         # drives, yards, back lanes: a house turns its front to one only when no street is in reach
AD = json.load(gzip.open(os.path.join(ROOT, 'tools/survey/addresses.json.gz')))['streets']; ADP = [(k, Point(v[i] / 10, v[i + 1] / 10)) for k, v in AD.items() for i in range(0, len(v), 2)]; adt = STRtree([p for _, p in ADP])
def address(q):                                               # the street a house is numbered on, where the map tells
    c = collections.Counter(ADP[i][0] for i in adt.query(q.buffer(.5)) if ADP[i][1].distance(q) < .5); return c.most_common(1)[0][0] if c else ''
def home(o):                                                  # that street, or else the nearest one
    if getattr(o, 'homeq', None) is not o.q:
        o.homeq = o.q; o.addr = address(o.q); near = sorted((RL[j].distance(o.q), RN[j]) for j in rt.query(o.q.buffer(42)) if not BACK[j]); o.home = o.addr if o.addr and any(n == o.addr for _, n in near) else near[0][1] if near else None
    return o.home
RLINE = unary_union([LineString(pts(r['line'])) for r in RT]); near110 = RLINE.buffer(48)
SP = []
for p in SF['polys']:
    q = Polygon(pts(p[2]))
    if q.is_valid and q.area > 5: SP.append(q)
st = STRtree(SP)
def kerb(P, r=30):
    i = st.query(P.buffer(r)); return min((SP[k].distance(P) for k in i), default=99)
# streets lined with shops; a box keeps a common name to the right town
SHOPS = {'Broad Street': None, 'High Street': None, 'Church Street': (0, 1700, 400, 2050), 'King Street': None, 'York Street': None, 'London Road': (-100, 1700, 260, 2500), 'Heath Road': (-700, 1500, 200, 2000),
 'George Street': None, 'Hill Street': None, 'The Quadrant': None, 'Hill Rise': None, 'Sheen Road': (1700, 3500, 2300, 4100), 'Kew Road': (1850, 3600, 2500, 4300), 'Upper Richmond Road West': (3300, 3900, 5600, 4700),
 'Clarence Street': None, 'Eden Street': None, 'Fife Road': None, 'Castle Street': None, 'Thames Street': None, 'Market Place': None, 'Stanley Road': None, 'Crown Road': None, 'Causeway': None, 'The Causeway': None, 'Waldegrave Road': (-700, -700, -300, -250),
 'Church Road': (-1100, -700, -500, -300), 'White Hart Lane': None, 'Station Road': None, 'Red Lion Street': None, 'Duke Street': None, 'The Green': (1500, 3300, 1900, 3600), 'Wood Street': None, 'Brook Street': None, 'Old London Road': None, 'Water Lane': None,
 'Priory Road': None, 'Milton Road': None, 'Ashley Road': None, 'Richmond Road': (300, 1950, 1300, 2700), 'St Margarets Road': (900, 2400, 1700, 3000), 'Saint Margarets Road': (900, 2400, 1700, 3000), 'Sandycombe Road': None, 'Church Lane': None, 'Lower Richmond Road': None, 'Castelnau': None, 'Barnes High Street': None}
MAIN = {'Broad Street', 'High Street', 'King Street', 'York Street', 'London Road', 'Heath Road', 'George Street', 'Hill Street', 'The Quadrant', 'Clarence Street', 'Eden Street', 'Upper Richmond Road West', 'Church Street', 'Church Road', 'Thames Street', 'Sheen Road', 'Kew Road'}
# landmarks whose look is a guess because no openly licensed photograph was found: replace them as soon as one turns up. Houses guessed the same way have a note that starts with GUESS in buildings_detail.json
GUESSED = {'montp': 'windows and doors'}
# landmarks: name, a point inside the footprint, whether everything touching it goes too
SPECIAL = [('archfront', 1904, 3621), ('hilltheatre', -1718, -300), ('stalbans', 410, -207), ('stmary', 352, -170), ('bank', -370, -446), ('zinc', -392, -421), ('fork', 167, 1844), ('crescent', 154, 1892), ('arcade', 3, 1694), ('lodge', -103, 1345), ('grotto', -178, 1246), ('white51', -17, 762),
    ('school', -88, 1330, (-76.7, 1331.4), (-73, 1337.5), (-78, 1342)),
    ('terrace', 234, 29.5, (231, 37.5), (228, 45.5), (225, 53.5), (222.1, 61.5), (219.1, 69.5), (216.1, 77.4)), ('oriel', 214, 1913), ('clock', 1915, 3481, (1922, 3481)), ('nose', 1881, 3489),
    ('mitre', -838, -2836, (-838, -2836), (-830, -2824)), ('store', 1862, 3468, (1862, 3468), (1862, 3460)), ('firest', 3150, 4156), ('crown', 2664, 4030), ('white54', 2720, 4067), ('quadb', 2554, 3980), ('terr', 1640, 3170), ('redarch', 1653, 3150), ('tower', 1665, 3127), ('townhall', 1655, 3209), ('redcorner', 1660, 3236),
    ('york', 424, 1960), ('temple', -2011, -1970), ('stjohn', 2079, 3797), ('ststephen', 1203, 2591), ('montp', 876, 2337), ('cinema', 1745, 3168), ('library', -278, -260),
    ('marblepub', 811, 2356), ('redbands', 1991, 3808), ('theatre', 2018, 3809), ('station', 1980, 3697), ('glassoffice', 2218, 3876), ('showroom', 2825, 4171), ('stables', -939, -2666), ('villa', -1968, -1937), ('greyhouse', -1733, -2078), ('gallery', -2074, -1912), ('twlib', 173, 1944), ('huf', -1321, -2365), ('kewvilla', -1927, -1489), ('chalet', -1352, -2352, (-1352, -2352), (-1347, -2345))]   # further points: other parts of the footprint that the model takes in; the rest of it stays

LF = {}                                                      # laser survey of the roofs, by place in the source
for r_ in rd('data/survey/roofs.json.gz')['buildings']:
    if r_.get('conf', 0) >= .5 and 'ridge' in r_ and r_.get('open_share', 0) < .3: LF[r_['cell'], r_['i']] = r_
TILE = []                                                    # how red each tiled roof is on the 2008 aerial photograph; the mean brown and the slope come from roofs also seen in street photographs
for r_ in rd('data/survey/roofs.json.gz')['buildings']:
    c_ = r_.get('colour')
    if c_ and c_[0] >= c_[2] * .97 and r_.get('conf', 0) >= .5: TILE.append((r_['at'][0], r_['at'][1], c_[0] / c_[2], c_[1] / c_[2]))
TILE = np.array(TILE)
def tilecol(o):                                              # median of the roofs within 14 m, so that a terrace keeps one colour; 8 steps of red
    c = o.q.centroid; k = (TILE[:, 0] - c.x) ** 2 + (TILE[:, 1] - c.y) ** 2 < 196
    if not k.any(): return None
    t = min(max((float(np.median(TILE[k, 2])) - .98) / .42, 0), 1); t = round(t * 7) / 7
    return '#%02x%02x%02x' % tuple(int(round(a + (b - a) * t)) for a, b in zip((92, 80, 71), (134, 76, 56)))
def lowblock(o):                                             # measured, and really one floor high all over
    r = LF.get(o.src); return o.src in ADDED or r is not None and r['ridge'] < 5.4 and not any(b['top'] > 6 for b in r.get('blocks', []))
# ---- bodies
class Body: pass
bodies = []; F = B['finish']; C = B['cover']; RO = B['roof']
def ringof(p): r = p[9]; return pts(r)
def poly(ps):
    if len(ps) < 3: return None
    q = Polygon(ps)
    if not q.is_valid: q = q.buffer(0)
    if isinstance(q, MultiPolygon): q = max(q.geoms, key=lambda g: g.area)
    return q if q.area > 1 else None
def orient(q): r = list(q.exterior.coords)[:-1]; return r if q.exterior.is_ccw else r[::-1]
def plane_piece(p):                                          # source: angle runs along the ridge, the plane falls to its right
    ps = ringof(p); a = p[4]; d = (math.sin(a), -math.cos(a)); s = [x * d[0] + y * d[1] for x, y in ps]; lo, hi = min(s), max(s); H = (p[1] - p[0]) / 10
    return [(x, y, p[0] / 10 + H * (1 - (v - lo) / max(hi - lo, .1))) for (x, y), v in zip(ps, s)]
def clip_half(ps, a, b, c):                                  # keep a x + b y <= c, for a polygon with heights or without
    o = []; n = len(ps)
    for i in range(n):
        p, q = ps[i], ps[(i + 1) % n]; u, v = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if u <= 0: o.append(p)
        if u * v < 0: t = u / (u - v); o.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return o
def area(ps): return .5 * sum(ps[i][0] * ps[(i + 1) % len(ps)][1] - ps[(i + 1) % len(ps)][0] * ps[i][1] for i in range(len(ps)))
def gable(ps, a, ev, H):
    c = (-math.sin(a), math.cos(a)); s = [x * c[0] + y * c[1] for x, y in ps]; lo, hi = min(s), max(s); m = (lo + hi) / 2; w = (hi - lo) / 2; z = lambda x, y: ev + H * (1 - abs(x * c[0] + y * c[1] - m) / w); o = []
    for g in (clip_half(ps, c[0], c[1], m), clip_half(ps, -c[0], -c[1], -m)):
        if len(g) > 2 and abs(area(g)) > .5: o.append([(x, y, z(x, y)) for x, y in g])
    return o
def hip(ps, ev, H):                                          # planes from every side of a convex outline
    q = Polygon(ps); h = q.convex_hull
    if h.area > q.area * 1.05 or h.area > q.area + 5: return None
    E = orient(h.simplify(.25)); n = len(E)
    if n > 9: return None
    L = []
    for i in range(n):
        (x0, y0), (x1, y1) = E[i], E[(i + 1) % n]; l = math.hypot(x1 - x0, y1 - y0); a, b = (y1 - y0) / l, -(x1 - x0) / l; L.append((a, b, a * x0 + b * y0))      # outward normal
    o = []; mx = .1; base = orient(q)
    for i, (a, b, c) in enumerate(L):
        f = [(x, y) for x, y in E]
        for j, (d, e, k) in enumerate(L):
            if j != i and len(f) > 2: f = clip_half(f, d - a, e - b, k - c) if False else clip_half(f, -(a - d), -(b - e), -(c - k))
        if len(f) > 2 and abs(area(f)) > .2: g = [(x, y, c - a * x - b * y) for x, y in f]; mx = max(mx, max(v[2] for v in g)); o.append(g)
    return [[(x, y, ev + H * max(0, d) / mx) for x, y, d in g] for g in o]
def wings(q, ang, limit=4):                                  # biggest upright rectangles (in the building's own axes) that cover the outline
    from shapely.affinity import rotate
    p = rotate(q, -math.degrees(ang), origin=(0, 0)).simplify(.3); P = p.buffer(.12); X = sorted({round(x, 1) for x, y in p.exterior.coords}); Y = sorted({round(y, 1) for x, y in p.exterior.coords})
    if len(X) > 15 or len(Y) > 15: return []
    from shapely.prepared import prep as pp; from shapely.geometry import box as bx; R_ = []; pr = pp(P)
    for i in range(len(X)):
        for j in range(i + 1, len(X)):
            if X[j] - X[i] < 2.4: continue
            for k in range(len(Y)):
                for l in range(k + 1, len(Y)):
                    if Y[l] - Y[k] < 2.4: continue
                    b = bx(X[i], Y[k], X[j], Y[l])
                    if pr.contains(b): R_.append(b)
    left = p; out = []
    while R_ and len(out) < limit:
        b = max(R_, key=lambda b: b.intersection(left).area * 1. + b.area * .15); g = b.intersection(left).area
        if g < 5: break
        out.append(b); left = left.difference(b)
        if left.area < p.area * .05: break
    cov = 1 - left.area / p.area
    return [[(x * math.cos(ang) - y * math.sin(ang), x * math.sin(ang) + y * math.cos(ang)) for x, y in list(b.exterior.coords)[:4]] for b in out] if cov > .8 else []
def rect_roof(ps, ev, pitch):                                # hipped roof over one rectangle, with its ridge and hips
    if area(ps) < 0: ps = ps[::-1]
    if math.dist(ps[0], ps[1]) < math.dist(ps[1], ps[2]): ps = ps[1:] + ps[:1]
    a, b, c, d = ps; L_, w = math.dist(a, b), math.dist(b, c); u = ((b[0] - a[0]) / L_, (b[1] - a[1]) / L_); v = ((d[0] - a[0]) / w, (d[1] - a[1]) / w); H = math.tan(math.radians(pitch)) * w / 2; k = min(w / 2, L_ / 2)
    P = lambda s, t, z: (a[0] + u[0] * s + v[0] * t, a[1] + u[1] * s + v[1] * t, ev + z); r0, r1 = P(k, w / 2, H), P(L_ - k, w / 2, H); A, B_, C_, D_ = P(0, 0, 0), P(L_, 0, 0), P(L_, w, 0), P(0, w, 0)
    f = [[A, B_, r1, r0], [B_, C_, r1], [C_, D_, r0, r1], [D_, A, r0]]; 
    if L_ - 2 * k < .3: f[0] = [A, B_, r0]; f[2] = [C_, D_, r0]
    return f, ([(r0, r1)] if L_ - 2 * k > .3 else []) + [(A, r0), (B_, r1), (C_, r1), (D_, r0)], H
def set_wings(o, pitch):
    f = o.front; a = math.atan2(f.b[1] - f.a[1], f.b[0] - f.a[0]) if getattr(o, 'front', None) is not None else o.ang; W_ = wings(o.q, a)
    if not W_: return False
    o.roofs = []; o.rg = []; h = 0
    for r in W_:
        fs, rg, H = rect_roof(r, o.eaves, pitch); o.roofs += fs; o.rg += rg; h = max(h, H)
    o.multi = True; o.top = o.eaves + h; o.kind = 'hipped'; return True
# fronts the map has in the wrong place: tools/survey/front_moves.json, [{"at": middle of the front, "wall": its two ends, "by": metres the real wall stands further back (minus: further out)}]; the back of the house stays
_f = os.path.join(ROOT, 'tools/survey/front_moves.json'); MOVES = json.load(open(_f)) if os.path.exists(_f) else []; mvt = STRtree([Point(m['at']) for m in MOVES]) if MOVES else None
LEN0 = []
def off_(w, ax, ay, nx, ny, d):
    o_ = (w[0] - ax) * nx + (w[1] - ay) * ny; k = max(0, o_ + d) if d > 0 else d if o_ > -.6 else 0; return w[0] - nx * k, w[1] - ny * k
def moved(q):                                                # the outline with its front moved, and by how much
    for i in (mvt.query(q.buffer(.4)) if mvt is not None else []):
        m = MOVES[i]; (ax, ay), (bx_, by_) = m['wall']; l = math.hypot(bx_ - ax, by_ - ay); ux, uy = (bx_ - ax) / l, (by_ - ay) / l; nx, ny = uy, -ux; d = m['by']
        if q.distance(Point(m['at'])) > .4 or not q.contains(Point(m['at'][0] - nx * .8, m['at'][1] - ny * .8)): continue
        P_ = lambda t, o_: (ax + ux * t + nx * o_, ay + uy * t + ny * o_)
        g = q.intersection(Polygon([P_(-40, -d), P_(l + 40, -d), P_(l + 40, -90), P_(-40, -90)])) if d > 0 else q.union(Polygon([P_(0, -.3), P_(l, -.3), P_(l, -d), P_(0, -d)])).buffer(.03, join_style=2).buffer(-.03, join_style=2)
        if isinstance(g, MultiPolygon): g = max(g.geoms, key=lambda k: k.area)
        if g.geom_type != 'Polygon' or g.area < .45 * q.area: print('front not moved', m['at']); continue
        g = g.simplify(.08); c = list(g.exterior.coords)[:-1]; c = c if g.exterior.is_ccw == q.exterior.is_ccw else c[::-1]; w = q.exterior.coords[0]; k = off_(w, ax, ay, nx, ny, d); j = min(range(len(c)), key=lambda j: math.dist(c[j], k)); g = Polygon(c[j:] + c[:j], [h.coords for h in g.interiors])      # the walls stay in their old order: the lot for doors and curtains is drawn wall by wall
        m['done'] = 1; off = lambda x, y: (x - ax) * nx + (y - ay) * ny; pull = lambda x, y: (lambda k: (x - nx * k, y - ny * k))(max(0, off(x, y) + d) if d > 0 else d if off(x, y) > -.6 else 0); LEN0.append(l); return g, d, pull
    return q, 0, None
bid = 0
for key, bs in B['cells'].items():
    for nth, b in enumerate(bs):
        bid += 1; mine = []
        flats = [p for p in b if RO[p[2]] != 'skillion' or p[0] == 0]; pieces = [p for p in b if RO[p[2]] == 'skillion' and p[0] > 0]
        for p in sorted(flats, key=lambda p: p[0]):
            q = poly(ringof(p))
            if q is None: continue
            q = q.simplify(.12)
            for h in p[10:]:
                hq = poly(pts(h))
                if hq is not None and hq.area > 12: q = q.difference(hq)
            if isinstance(q, MultiPolygon): q = max(q.geoms, key=lambda g: g.area)
            if q.area < 3: continue
            c0 = q.centroid; q0 = q; q, mv_, pull_ = moved(q)
            o = Body(); o.moved = mv_; o.len0 = LEN0[-1] if mv_ else 0; o.pull = pull_; o.q0 = q0 if mv_ else None; o.c0 = c0; o.bid = bid; o.src = (key, nth); o.q = q; o.ring = orient(q); o.holes = [list(h.coords)[:-1] for h in q.interiors]; o.base = p[0] / 10; o.top = p[1] / 10; o.kind = RO[p[2]]; o.rise = p[3] / 10; o.ang = p[4]; o.fin = F[p[5]].split(':')[1]; o.cov = C[p[6]].split(':')[1]
            o.lone = False; o.multi = False; o.rg = None; o.front = None; o.storey = p[7] / 10; o.roofs = []; o.key = key; o.eaves = o.top; o.rear = False; o.upper = p[0] > 0
            if o.kind in ('gabled', 'saltbox', 'half_hipped', 'gambrel') and o.rise > .3: o.eaves = o.top - o.rise; o.roofs = gable(o.ring, o.ang, o.eaves, o.rise)
            elif o.kind in ('hipped', 'pyramidal', 'mansard') and o.rise > .3: o.eaves = o.top - o.rise; o.roofs = hip(o.ring, o.eaves, o.rise) or gable(o.ring, o.ang, o.eaves, o.rise)
            elif o.kind == 'skillion': o.kind = 'flat'
            if mv_: o.alias = '%d_%d' % (round(c0.x), round(c0.y))      # it keeps the name it had
            mine.append(o)
        for p in pieces:
            pp = poly(ringof(p))
            if pp is None: continue
            c = pp.representative_point(); best = min(mine, key=lambda o: (0 if o.q.buffer(.1).contains(c) else 5) + abs(o.top - p[0] / 10), default=None)
            if best is None: continue
            g = plane_piece(p); g = g if area(g) > 0 else g[::-1]; g = [(*best.pull(x, y), z) for x, y, z in g] if getattr(best, 'pull', None) else g; best.roofs.append(g); best.kind = 'pieces'; best.cov = C[p[6]].split(':')[1]
        for o in mine:
            if len(o.roofs) == 1 and o.kind == 'pieces' and o.q.area > 40 and o.base < 1 and abs(area(o.roofs[0])) > .8 * o.q.area and max(v[2] for v in o.roofs[0]) - min(v[2] for v in o.roofs[0]) > .8: o.eaves = min(v[2] for v in o.roofs[0]); o.top = o.eaves; o.roofs = []; o.kind = 'flat'; o.lone = True; o.cov = 'slate' if o.cov == 'flat' else o.cov
        mine.sort(key=lambda o: o.base)                         # storeys drawn one on another with the same outline are one body
        for u in list(mine):
            if not u.upper: continue
            for w in mine:
                if w is u or w.kind != 'flat' or w.roofs or abs(w.top - u.base) > .7 or w.base >= u.base: continue
                x = w.q.intersection(u.q).area
                if x > .72 * w.q.area and x > .72 * u.q.area:
                    if u.roofs:
                        w.q, w.ring, w.holes = u.q, u.ring, u.holes
                        if u.moved: w.c0 = u.c0
                    w.top, w.eaves, w.roofs, w.kind, w.cov, w.rise, w.ang = u.top, u.eaves, u.roofs, u.kind, u.cov, u.rise, u.ang; mine.remove(u); break
        bodies += mine
print('bodies', len(bodies))
# drop bodies buried in another one, or drawn twice
tr = STRtree([o.q for o in bodies]); dead = set()
for i, o in enumerate(bodies):
    for j in tr.query(o.q):
        w = bodies[j]
        if i == j or i in dead or j in dead or abs(w.base - o.base) > .5 and not (w.base <= o.base and w.top >= o.top): continue
        x = o.q.intersection(w.q).area
        if x < .5 * o.q.area or o.q.area > w.q.area * 1.05: continue
        if x > .85 * o.q.area and o.top <= w.top + .4: dead.add(i)
        elif x > .85 * w.q.area and w.top <= o.top + .4: dead.add(j)
        elif x > .3 * o.q.area and o.top <= w.top:                       # partly under a taller one: keep what sticks out
            d = o.q.difference(w.q); d = max(d.geoms, key=lambda g: g.area) if isinstance(d, MultiPolygon) else d
            if d.is_empty or d.area < 6 or o.roofs: dead.add(i)
            else: o.q = d; o.ring = orient(d); o.holes = []
print('duplicates dropped', len(dead)); bodies = [o for i, o in enumerate(bodies) if i not in dead]; tr = STRtree([o.q for o in bodies])

# ---- footprints taken apart or removed, from tools/buildings_detail.json: {"op": "drop" | "cut", "at": [x, y] or "id", ...}
_f = os.path.join(ROOT, 'tools/buildings_detail.json'); OPS = [d for d in (json.load(open(_f)) if os.path.exists(_f) else []) if 'op' in d]
print('fronts moved', sum('done' in m for m in MOVES), 'of', len(MOVES), [m['at'] for m in MOVES if 'done' not in m])
mid0 = lambda o: o.c0 if getattr(o, 'moved', 0) else o.q.centroid      # the middle a house had before its front was moved: what is drawn by lot hangs on it, so the house keeps its looks
def nameof(o): return getattr(o, 'alias', None) or '%d_%d' % (round(o.q.centroid.x), round(o.q.centroid.y))
def half(q, a, b, right):                                    # the part of q on one side of the endless line through a and b
    l = math.dist(a, b); u = ((b[0] - a[0]) / l, (b[1] - a[1]) / l); k = -1 if right else 1; n = (-u[1] * k, u[0] * k); P = lambda s, t: (a[0] + u[0] * s + n[0] * t, a[1] + u[1] * s + n[1] * t)
    r = q.intersection(Polygon([P(-500, 0), P(500, 0), P(500, 500), P(-500, 500)])); return max(r.geoms, key=lambda g: g.area) if hasattr(r, 'geoms') else r
for d in OPS:
    hit = [o for o in bodies if bool(d.get('upper')) == o.upper and (nameof(o) == d['id'] if 'id' in d else o.q.distance(Point(d['at'])) < .3)]
    if d['op'] == 'drop': hit = [o for o in hit if o.q.area < d.get('max', 1e9)]
    if not hit:
        if not QUICK: print('op without a building', d)
        continue
    if d['op'] == 'drop': bodies = [o for o in bodies if o not in hit]; continue
    if d['op'] == 'ring':                                    # a plainer outline, straightened by eye: {"id", "ring": [[x, y], ...]}
        o = max(hit, key=lambda o: o.q.area); name = nameof(o); q = Polygon(d['ring']); o.q = q; o.ring = orient(q); o.holes = []; o.roofs = []; o.rg = None; o.multi = False; o.kind = 'flat'; o.top = o.eaves; o.cutpiece = True; o.alias = name; o.trades = d.get('trades'); continue
    if d['op'] == 'round':                                   # a rounded corner: {"id", "p": [x, y] the corner, "r": m from the corner to where the curve starts, "n": pieces}
        o = max(hit, key=lambda o: o.q.area); name = nameof(o); r = [tuple(c[:2]) for c in orient(o.q)]; k = min(range(len(r)), key=lambda i: math.dist(r[i], d['p'])); c, a, b = r[k], r[k - 1], r[(k + 1) % len(r)]
        if math.dist(c, d['p']) > 1.5: print('round missed', d); continue
        e = lambda q: (c[0] + (q[0] - c[0]) * min(.8, d['r'] / math.dist(c, q)), c[1] + (q[1] - c[1]) * min(.8, d['r'] / math.dist(c, q))); s, z = e(a), e(b); n = d.get('n', 5)
        arc = [((1 - t) ** 2 * s[0] + 2 * t * (1 - t) * c[0] + t * t * z[0], (1 - t) ** 2 * s[1] + 2 * t * (1 - t) * c[1] + t * t * z[1]) for t in (i / n for i in range(n + 1))]; q = Polygon(r[:k] + arc + r[k + 1:])
        o.q = q; o.ring = orient(q); o.holes = []; o.roofs = []; o.rg = None; o.multi = False; o.kind = 'flat'; o.top = o.eaves; o.cutpiece = True; o.alias = name; continue
    if d['op'] == 'join':                                    # two footprints that are one building: {"id": keeps its name, "with": [ids]}
        o = max(hit, key=lambda o: o.q.area); name = nameof(o); w = [b for b in bodies if b is not o and nameof(b) in d['with']]; q = unary_union([o.q] + [b.q for b in w]).buffer(.06, join_style=2).buffer(-.06, join_style=2).simplify(d.get('tol', .1))
        if len(w) != len(d['with']) or q.geom_type != 'Polygon': print('join missed', d); continue
        o.q = q; o.ring = orient(q); o.holes = []; o.roofs = []; o.rg = None; o.multi = False; o.kind = 'flat'; o.top = o.eaves = max(b.eaves for b in [o] + w); o.lone = False; o.cutpiece = True; o.alias = name; bodies = [b for b in bodies if b not in w]; continue
    o = max(hit, key=lambda o: o.q.area); name = nameof(o); a, b = d['line']; q1, q2 = half(o.q, a, b, True), half(o.q, a, b, False)     # the new piece lies to the right of the line, or to the left with "left"
    if d.get('left'): q1, q2 = q2, q1
    if q1.area < 3 or q2.area < 3: print('cut missed', d); continue
    n = Body(); n.__dict__.update(o.__dict__); bid += 1; n.bid = bid; n.alias = d['new']; n.slab = o if d.get('shop') else None; o.alias = name; n.front_of = None
    if 'was' in d: n.moved, n.len0, n.c0 = d['was'][0], d['was'][1], Point(d['was'][2:]); n.trades = d.get('trades')      # [metres the front has moved back, its length, the middle x, y of the house on the map]: names are drawn by the old place, so no neighbour is renamed
    if d.get('shop'): o.front_of = n
    for w, q in ((n, q1), (o, q2)):
        q = q.simplify(d.get('tol', .1)); w.q = q; w.ring = orient(q); w.holes = []; w.roofs = []; w.rg = None; w.multi = False; w.kind = 'flat'; w.top = w.eaves; w.lone = False; w.cutpiece = True
    if 'h' in d: n.top = n.eaves = d['h']
    if 'name' in d: o.alias = d['name']                      # the name the rest goes by from here on (an id below may belong to a part split off later)
    bodies.append(n)
tr = STRtree([o.q for o in bodies])

# ---- low-rise flat-roofed houses are nearly always wrong in the source: give them a roof
def quadlike(q): m = q.minimum_rotated_rectangle; return q.area / max(m.area, .1) > .86
fixed = 0

# ---- facts from photographs
CHECKED = (3840, 4200, 4600, 5000, 5380, 5760, 6100, 6800, 7500, 8150)               # sections the checkers have signed off
def survey():                                                # facts from the 2019 street photographs, then tools/buildings_detail.json, then hand corrections
    best = {}; conf = lambda o: max([v.get('confidence') or 0 for v in (o, o.get('survey') or {}, o.get('extra') or {})]); pre = []
    for f in sorted(glob.glob(os.path.join(ROOT, 'tools/survey/overrides_*.json'))):
        if int(re.findall(r'\d+', os.path.basename(f))[0]) not in CHECKED: continue
        try: d = json.load(open(f))
        except ValueError as e: print('unreadable', f, e); continue
        for o in d:
            k = str(o.get('id') or o.get('at'))
            if k not in best or conf(o) > conf(best[k]): best[k] = o
    f = os.path.join(ROOT, 'tools/buildings_detail.json'); D = [d for d in json.load(open(f)) if 'op' not in d] if os.path.exists(f) else []
    f = os.path.join(ROOT, 'tools/buildings_overrides.json'); H = json.load(open(f)) if os.path.exists(f) else []
    return list(best.values()) + D + H
OV = survey()
TOLD = {d['id'] for d in OV if 'id' in d and {'floors', 'bays', 'door', 'front', 'shopfront', 'style', 'wall', 'windows'} & set(d)}

ON = {d['id']: d['on'] for d in OV if 'id' in d and 'on' in d}      # corner houses read from a photo taken in this street: the front is the wall on it, however short
# ---- street-facing edges
def edges(o): r = o.ring; return [(r[i], r[(i + 1) % len(r)]) for i in range(len(r))]
def analyse(o):
    o.E = []
    for a, b in edges(o):
        l = math.dist(a, b); m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); n = ((b[1] - a[1]) / max(l, .01), -(b[0] - a[0]) / max(l, .01)); e = Body(); e.a, e.b, e.l, e.m, e.n = a, b, l, m, n; e.code = 2; e.low = 0; e.street = ''; e.yard = False; e.kerb = 99; e.dist = 99; o.E.append(e)
        if l < .25: continue
        cov = []; k = max(3, min(12, int(l / 1.2)))
        for i in range(k):
            t = (i + .5) / k; P = Point(a[0] + (b[0] - a[0]) * t + n[0] * .3, a[1] + (b[1] - a[1]) * t + n[1] * .3); z = 0
            for j in tr.query(P):
                w = bodies[j]
                if w is not o and w.q.intersects(P) and w.base < .5 and w.eaves > o.base + 1.2 or (w is not o and w.upper and abs(w.base - o.base) < 1 and w.q.intersects(P)): z = max(z, w.eaves)
            cov.append(z)
        c = sum(z > 0 for z in cov) / k; e.cov = c
        if c >= .75 and (not cov[0] or not cov[-1]) and (1 - c) * l > .7 and o.base < .05: e.code = 1; e.low = .1      # the neighbour stands further back or forward: the end of this wall is in the open (0.1: no gutter on it)
        elif c >= .75: e.low = min(z for z in cov if z > 0); e.code = 1 if o.top > e.low + .25 else 0
        elif c > .15: e.code = 1; e.part = True
        hid = e.code == 1 and l > 2.4 and o.top - max(e.low, o.base) > 2.2
        if e.code != 2 and not hid or l < 1.2: continue
        P = Point(m); bd = None; sd = None; hm = home(o)
        for j in rt.query(P.buffer(42)):
            g = RL[j]; q = g.interpolate(g.project(P)); d = P.distance(q)
            if d < .5: continue
            dot = ((q.x - m[0]) * n[0] + (q.y - m[1]) * n[1]) / d
            if dot < .55: continue
            s = d * (1.8 if RC[j] == 'service' else 1) + (1 - dot) * 12
            if bd is None or s < bd[0]: bd = (s, d, RN[j], RC[j], q)
            if RN[j] == hm and not BACK[j] and (sd is None or s < sd[0]): sd = (s, d, RN[j], RC[j], q)
        e.yard = bool(bd and bd[3] == 'service' and sd)
        if e.yard: bd = sd           # a drive lies between the house and its street: it still faces the street
        if bd:
            ray = LineString([(m[0] + n[0] * .4, m[1] + n[1] * .4), (bd[4].x, bd[4].y)])
            if hid:
                if RC[0] and bd[3] != 'service' and not any(bodies[j] is not o and bodies[j].top > o.top - 2 and bodies[j].q.intersects(ray) for j in tr.query(ray)): e.over = True
            elif not any(bodies[j] is not o and bodies[j].top > 2.4 and bodies[j].q.intersects(ray) for j in tr.query(ray)):
                e.dist = bd[1]; e.street = bd[2]; e.kerb = kerb(P); e.code = 3 if bd[3] != 'service' else 2
                if e.code == 3 and near110.contains(P): e.code = 4
for o in bodies: analyse(o)
def front(o):                                                 # a wall straight on a street comes first; one with a drive before it only when there is no other, or when the house is numbered on that street and has nothing else on it
    if ON and nameof(o) in ON:
        w = [e for e in o.E if e.code >= 3 and e.l > 2.4 and e.street == ON[nameof(o)]]
        if w: return max(w, key=lambda e: e.l)
    f = [e for e in o.E if e.code >= 3 and not e.yard]; y = [e for e in o.E if e.code >= 3 and e.yard and e.l > 2.4]
    if f and y and nameof(o) in TOLD:                         # set from a photo: stays as it is
        for e in y: e.code = 2
    elif y and (not f or y[0].street == o.addr and all(e.street != o.addr for e in f)): f = y
    return max(f, key=lambda e: e.l - e.kerb * .15 + (2 if e.code == 4 else 0)) if f else None
def in_box(n, x, y): b = SHOPS.get(n, 0); return b is None or (b and b[0] < x < b[2] and b[1] < y < b[3])
nshop = 0; nsplit = 0; new = []
def boxrule(o):                                              # by street and kerb: only fills in beside shops the map or a photo knows (tools/shop_rule.py)
    if o.upper or not o.front: return None
    fe = [e for e in o.E if e.code >= 3 and not e.yard and e.kerb < 7.5 and e.l > 2.2 and in_box(e.street, *e.m)]
    if fe and o.top > 2.7 and o.area > 24 and o.fin not in ('ragstone',):
        e = max(fe, key=lambda e: e.l - e.kerb * .3); joined = any(x.code in (0, 1) for x in o.E)
        if e.street in MAIN and e.kerb < 7 or joined and e.kerb < 5.5 or e.street in ('Castelnau',) and joined and e.kerb < 5: return e
    if o.src in SHOPSRC:                                     # told by the map: the shop side is the longest one near a kerb
        fe = [e for e in o.E if e.code >= 3 and e.kerb < 12 and e.l > 2.2]
        if fe: return max(fe, key=lambda e: e.l - e.kerb * .3)
for o in bodies: o.front = front(o); o.shop = False; o.area = o.q.area; o.sell = None
sys.path.insert(0, os.path.join(ROOT, 'tools')); import shop_rule
_t = STRtree([o.q for o in bodies]); _n = {}; said = {}; told_ = set()       # what photos say: a shop or a house
for o in bodies: _n.setdefault(nameof(o), o)
for v in OV:
    if 'to' in v: _l = LineString([v['at'], v['to']]); _h = [bodies[j] for j in _t.query(_l.buffer(9)) if bodies[j].q.centroid.distance(_l) < 9]
    elif 'at' in v: _h = [bodies[j] for j in _t.query(Point(v['at'])) if bodies[j].q.distance(Point(v['at'])) < .6]
    elif v.get('id') in _n: _h = [_n[v['id']]]
    else: _p = Point(*map(int, v['id'].split('_'))) if re.fullmatch(r'-?\d+_-?\d+', v.get('id', '')) else None; _h = [bodies[j] for j in _t.query(_p) if bodies[j].q.contains(_p)][:1] if _p else []      # the id of a front range that is raised below: the building it is cut from
    for o in _h:
        told_.add(id(o))
        if 'shopfront' in v or 'inn' in v: said[id(o)] = bool(v.get('shopfront'))
SELL, NOSELL, UNPLACED, _by = shop_rule.decide(bodies, os.path.join(ROOT, 'tools/survey/shop_points.json.gz'), RLINE, said, boxrule)
for o in bodies:                                             # those the old rule had too are shops from here on; the new ones only after the roofs, so that their measured height and roof stay
    if id(o) in told_:                                       # buildings a photo speaks of go through the raising of front ranges as they always did, so that outline and id stay; those the map makes no shop of lose it after the roofs
        w = boxrule(o)
        if w is not None: o.shop = True; o.front = w; nshop += 1; o.unsell = id(o) not in SELL
    if id(o) not in SELL: continue
    e, how, trades = SELL[id(o)]; was = boxrule(o) is not None
    if how == 'photo' and not was: continue                  # set with the override
    o.sell = dict(m=e.m, n=e.n, how=how, trades=trades, late=not was, street=e.street, keep=id(o) in told_)      # keep: details from a photo are placed along the front it had
    if was and id(o) not in told_: o.shop = True; o.front = e; nshop += 1
for o in bodies:                                             # a shop split off by a cut: its point on the map lies in the house behind, the trade comes from the cut
    if getattr(o, 'trades', None) and o.sell is None and o.front is not None: o.shop = True; o.sell = dict(m=o.front.m, n=o.front.n, how='cut', trades=list(o.trades), late=False, street=o.front.street, keep=True)
print('shops by', dict(collections.Counter(v[1] for v in SELL.values())), 'points placed by', dict(_by), 'not placed', len(UNPLACED), 'left as houses', dict(collections.Counter(NOSELL.values())))
stacked = {o.bid for o in bodies if o.upper}
# deep single-storey shop blocks in the centres: the front range really stands two or three floors high
for o in list(bodies):
    if getattr(o, 'cutpiece', False) or not (o.shop and o.kind == 'flat' and o.top < 6.6 and o.front.street in MAIN and o.area < 1400 and o.bid not in stacked) or lowblock(o): continue
    rnd = zlib.crc32(('%s%d' % (o.front.street, int(o.front.m[0] // 28 + o.front.m[1] // 28))).encode()) % 100
    if rnd < 18: continue
    e = o.front; dep = 10.5; lvl = 2 if rnd < 45 else 3; h = lvl * 3.1 + .5
    c = -(e.n[0] * e.a[0] + e.n[1] * e.a[1]) + dep; fr = clip_half(o.ring, -e.n[0], -e.n[1], c); bk = clip_half(o.ring, e.n[0], e.n[1], -c)
    qf, qb = poly(fr) if len(fr) > 2 else None, poly(bk) if len(bk) > 2 else None
    if qf is None or qf.area < 20: continue
    if qb is not None and qb.area > 12:
        n = Body(); n.__dict__.update(o.__dict__); n.q = qb; n.ring = orient(qb); n.shop = False; n.rear = True; n.holes = []; n.roofs = []; new.append(n)
    o.q = qf; o.ring = orient(qf); o.holes = []; o.top = o.eaves = h; o.split = True; nsplit += 1
bodies += new
for o in bodies:
    o.fixed = False
    if getattr(o, 'cutpiece', False): continue
    if o.kind == 'flat' and o.bid not in stacked and not o.upper and not o.rear and 32 < o.q.area < 210 and (2.4 if o.lone else 4.6) < o.top < 11.5 and quadlike(o.q) and (not o.shop or hash(str(o.q.centroid.x)) % 1 == 0 and len(o.ring) <= 6) and getattr(o, 'front', None) is not None:
        E = [(math.dist(a, b), a, b) for a, b in edges(o)]; f = o.front; a = math.atan2(f.b[1] - f.a[1], f.b[0] - f.a[0]); c = (-math.sin(a), math.cos(a)); s = [x * c[0] + y * c[1] for x, y in o.ring]; run = (max(s) - min(s)) / 2
        rise = min(run * math.tan(math.radians(34)), 3.6); joined = any(e.code in (0, 1) and e.l > 3 for e in o.E)
        if 1.2 < rise:
            if o.top > 6.8 and not o.lone: o.eaves = o.top - min(1.0, rise * .3)
            o.top = o.eaves + rise; o.rise = rise; o.ang = a; g = None if joined or o.shop else hip(o.ring, o.eaves, rise); o.kind = 'hipped' if g else 'gabled'; o.roofs = g or gable(o.ring, a, o.eaves, rise); o.fixed = True; fixed += 1
            if o.cov == 'flat': o.cov = 'slate'
    elif o.kind == 'flat' and o.bid not in stacked and not o.upper and not o.rear and (o.lone or not o.shop) and 40 < o.q.area < 620 and (2.6 if o.lone else 4.4) < o.top < 12.6 and o.front is not None and near110.contains(o.q.centroid):
        if o.top > 6.8 and not o.lone: o.eaves = o.top - .5
        if set_wings(o, 33): o.fixed = True; fixed += 1; o.cov = 'slate' if o.cov == 'flat' else o.cov
        else: o.eaves = o.top
print('shops', nshop, 'front ranges raised', nsplit, 'roofs added', fixed, 'rear parts', len(new))
tr = STRtree([o.q for o in bodies])
for o in bodies: s, f = o.shop, o.front if hasattr(o, 'front') else None; analyse(o); o.front = front(o); o.shop = s
for o in bodies:
    if o.shop:
        fe = [e for e in o.E if e.code >= 3 and e.l > 2.2]
        if fe: o.front = max(fe, key=lambda e: e.l - e.kerb * .5)
        else: o.shop = False
for o in bodies:                                             # shops from the map: the wall found before the roofs were made
    if getattr(o, 'unsell', False): o.shop = False
    s_ = o.sell
    if not s_ or o.upper or getattr(o, 'rear', False): continue
    fe = [e for e in o.E if e.code >= 3 and e.l > 2.2 and e.n[0] * s_['n'][0] + e.n[1] * s_['n'][1] > .9 and math.dist(e.m, s_['m']) < 6]
    if not fe: o.sell = None; continue
    if s_['late']: nshop += 1
    e = o.front = o.front if s_['keep'] and o.front is not None and o.front.code >= 3 else min(fe, key=lambda e: math.dist(e.m, s_['m'])); o.shop = True
    e.away = e.kerb; e.kerb = min(e.kerb, 8.9)               # the mesher puts no shop glass more than 9 m from the kerb: here the map says there is some
    if s_['late']:
        for w in o.E:                                        # a long flank in a side street keeps its windows
            if w is not e and w.code >= 3 and (w.l > 6.5 or w.street != e.street and w.l > 4.5) and w.n[0] * e.n[0] + w.n[1] * e.n[1] < .8: w.kerb = max(w.kerb, 9.1)
print('shops with those from the map', nshop)

# ---- rows of joined buildings share a builder
par = list(range(len(bodies)))
def find(i):
    while par[i] != i: par[i] = par[par[i]]; i = par[i]
    return i
for i, o in enumerate(bodies): o.nb = 0
for i, o in enumerate(bodies):
    if o.upper or o.rear or o.q.area < 28: continue
    for j in tr.query(o.q.buffer(.3)):
        w = bodies[j]
        if j == i or w.upper or w.rear or w.q.area < 28: continue
        inter = o.q.buffer(.25).intersection(w.q.buffer(.25)).area
        if inter > 1.2 * .5:
            if o.bid != w.bid: o.nb += 1
            if (o.bid == w.bid or abs(o.eaves - w.eaves) < 1.1 and max(o.q.area, w.q.area) / min(o.q.area, w.q.area) < 2.6 and o.shop == w.shop): par[find(i)] = find(j)
G = collections.defaultdict(list)
for i, o in enumerate(bodies): G[find(i)].append(o)
FM = dict(london_stock=STOCK, red_brick=RED, stucco=RENDER, portland_stone=RENDER, ragstone=RAG, metal_clad=CONC, modern_clad=BROWN, concrete=CONC, timber=BROWN, glass=CONC)
cnt = collections.Counter(); 
for g in G.values():
    seed = zlib.crc32(('%.0f %.0f' % min((mid0(o).x, mid0(o).y) for o in g)).encode()); r = lambda k: ((seed >> k) % 101) / 100
    big = sum(o.q.area for o in g); n = len({o.bid for o in g}); fin = collections.Counter()
    for o in g: fin[o.fin] += o.q.area
    fin = fin.most_common(1)[0][0]; pitched = sum(o.q.area for o in g if o.roofs) > big * .5; ev = max(o.eaves for o in g); hipd = any(o.kind == 'hipped' for o in g) or any(len(o.roofs) > 2 for o in g)
    a = big / n; shop = any(o.shop for o in g) and not (a > 330 and all(not o.shop or o.sell and o.sell['late'] for o in g)); mainr = any(o.front is not None for o in g); street = next((o.front.street for o in g if o.front is not None), '')
    wall = FM.get(fin, STOCK); roof = CLAY if any(o.cov == 'clay' for o in g) else SLATE
    if a < 30 and ev < 4.2 or not mainr and a < 60 and ev < 3.6: s = SHED
    elif shop: s = PARADE
    elif a > 330 or a > 210 and not pitched: s = POSTWAR if (pitched or fin in ('red_brick', 'london_stock') and r(0) < .72) else MODERN
    elif not pitched and 45 < a < 460 and ev < 12.5 and fin in ('london_stock', 'red_brick') and any(o.front is not None and near110.contains(o.q.centroid) for o in g): s = VIC if r(1) < .6 else POSTWAR
    elif not pitched and a > 45: s = MODERN if r(1) < .5 else POSTWAR
    elif n >= 3: s = VIC if fin != 'red_brick' or r(2) < .35 else EDW
    elif n == 2: s = THIRTIES if (hipd and ev < 6.6) or ev < 5.6 and r(2) < .6 else EDW if fin == 'red_brick' else VIC
    else: s = THIRTIES if hipd and ev < 5.8 else VIC if ev > 6.8 or fin == 'london_stock' else EDW if fin == 'red_brick' else THIRTIES
    if s == EDW: wall = ORANGE if r(3) < .55 else RED; roof = CLAY if r(4) < .45 else roof
    if s == VIC and fin == 'red_brick': wall = RED
    if s == VIC: roof = SLATE if r(4) < .85 else CLAY
    if s == THIRTIES: wall = PEBBLE if r(3) < .42 else RENDER if r(3) < .55 else ORANGE; roof = CLAY if r(4) < .92 else SLATE
    if s == POSTWAR: wall = BROWN if fin == 'red_brick' and r(3) < .6 else ORANGE if fin == 'red_brick' else STOCK if fin == 'london_stock' and r(3) < .6 else BROWN
    if s == MODERN: wall = STOCK if r(3) < .45 else BROWN if r(3) < .7 else RENDER
    if s == SHED: wall = RED if fin == 'red_brick' else BROWN
    if s == PARADE: wall = {'stucco': RENDER, 'portland_stone': ASHLAR if r(3) < .25 else RENDER, 'london_stock': STOCK, 'red_brick': RED if r(3) < .5 else ORANGE}.get(fin, RED)
    if fin == 'ragstone': wall = RAG
    if s == PARADE and wall in (RENDER, ASHLAR) and all(not o.shop or o.sell and o.sell['late'] for o in g): wall = RED if r(5) < .48 else BROWN if r(5) < .66 else STOCK if r(5) < .8 else RENDER     # what the source calls stucco or stone is brick in 102 of the 129 photographs
    for o in g: o.style, o.wall, o.roof, o.gseed, o.n = s, wall, roof, seed, n; cnt[s] += 1
low = {}
for o in sorted(bodies, key=lambda o: (o.shop, o.q.area)):
    if not o.upper: low[o.bid] = o
for o in bodies:
    w = low.get(o.bid)
    if o.upper and w is not None: o.style, o.wall, o.roof, o.gseed, o.shop = w.style if w.style != SHED else MODERN, w.wall, w.roof, w.gseed, False
print('styles', dict(cnt))

STYLES = dict(victorian=VIC, edwardian=EDW, thirties=THIRTIES, postwar=POSTWAR, parade=PARADE, modern=MODERN, shed=SHED, plain=PLAIN); WALLS = dict(stock=STOCK, red=RED, orange=ORANGE, brown=BROWN, render=RENDER, pebble=PEBBLE, rag=RAG, concrete=CONC, ashlar=ASHLAR, tile=CLAY, painted=ORANGE)
FLOOR = {VIC: 3.0, EDW: 2.9, THIRTIES: 2.65, POSTWAR: 2.7, PARADE: 3.2, MODERN: 2.9, SHED: 2.6, PLAIN: 3.0}
bido = lambda o: '%d_%d' % (round(o.q.centroid.x), round(o.q.centroid.y)); tr = STRtree([o.q for o in bodies]); idx = {bido(o): o for o in bodies}; idx.update({o.alias: o for o in bodies if getattr(o, 'alias', None)}); used = 0
SIGNK = [v[1] for v in json.load(open(os.path.join(ROOT, 'game/assets/buildings/signs.json')))]; SIGNN = [v[0] for v in json.load(open(os.path.join(ROOT, 'game/assets/buildings/signs.json')))]
def signs():                                                  # one shop unit per business on the map, with a sign of its trade; the same sign again as far away as it can be
    PTS = [(v[0] / 10, v[1] / 10) for v in json.load(gzip.open(os.path.join(ROOT, 'tools/survey/shop_points.json.gz')))['points']]; put = []; C = collections.defaultdict(list); [C[k].append(i) for i, k in enumerate(SIGNK[:117])]
    for o in sorted((o for o in bodies if o.shop and o.sell and o.sell['trades']), key=lambda o: (o.front.street, mid0(o).x + mid0(o).y)):
        l = o.len0 if getattr(o, 'moved', 0) else o.front.l; tr_ = o.sell['trades'][:max(1, int(l / 3.2))]; n = len(tr_) if o.q.area > 330 else max(len(tr_), round(l / 5.6), 1); c = mid0(o); u = []; o.ov = dict(getattr(o, 'ov', {}))
        far = {}
        for x, y, s in put: far[s] = min(far.get(s, 250), math.hypot(x - c.x, y - c.y))
        for i in range(n):
            t = tr_[i] if i < len(tr_) else -1
            a = C[t] if t in C else [s for s, k in enumerate(SIGNK[:117]) if k != 4]; m = max(far.get(s, 250) for s in a); b = [s for s in a if far.get(s, 250) >= m]      # the sign of that trade that is furthest away
            s = b[zlib.crc32(('%.0f %.0f %d' % (c.x, c.y, i)).encode()) % len(b)]; far[s] = 0; put.append((c.x, c.y, s)); u.append(s)
        o.ov['shops'] = u; to = 0
        if o.sell['late'] and id(o) not in told_ and 8 not in tr_:
            if o.q.area > 330 and l > 14 * n: to = max(9 * n / l, .15)      # a cafe in a big block takes a corner of the front, a supermarket all of it
            elif o.q.area <= 330 and l / 5.6 > 2.5 * len(tr_): n = 2 * len(tr_); o.ov['shops'] = u[:n]; to = 5.6 * n / l      # one shop on the map in a long front: not five
        if to:                                               # what is left has windows on the ground floor
            q_ = [(o.q.distance(Point(x, y)), x, y) for x, y in PTS if abs(x - c.x) < 60 and abs(y - c.y) < 60]; q_ = min(q_, default=(9,)); e = o.front      # at the end of the wall where the map has it
            t_ = ((q_[1] - e.a[0]) * (e.b[0] - e.a[0]) + (q_[2] - e.a[1]) * (e.b[1] - e.a[1])) / l / l if q_[0] < 3 else 0; far_ = t_ > .5
            k = max(1, round((1 - to) * l / 2.6)); o.ov['shopTo'] = round(to, 2); o.ov['floors'] = [[[round((0 if far_ else to) + (1 - to) * (i + .5) / k, 3)] for i in range(k)]]
            if far_: o.ov['shopFrom'] = round(1 - to, 2)
signs()
def kerbout(f): v = kerbline(f, 0, f.l); return round(v if v < 30 else getattr(f, 'away', f.kerb), 1)      # to the edge of the road as it lies now, not as the old map had it
def shoplist(): json.dump(dict(shops=[dict(id=nameof(o), x=round(o.q.centroid.x, 1), y=round(o.q.centroid.y, 1), how=o.sell['how'] if o.sell else 'photo', new=bool(o.sell and o.sell['late']), street=o.front.street, front=[round(v, 1) for v in (*o.front.a, *o.front.b)], out=[round(v, 3) for v in o.front.n], kerb=kerbout(o.front), eaves=round(o.eaves, 1), style=o.style, wall=o.wall, trades=o.sell['trades'] if o.sell else []) for o in bodies if o.shop and o.front is not None],
    houses=[dict(id=nameof(o), x=round(o.q.centroid.x, 1), y=round(o.q.centroid.y, 1), why=NOSELL[id(o)], was=boxrule(o) is not None) for o in bodies if id(o) in NOSELL], unplaced=UNPLACED), open(os.environ['SHOPDBG'], 'w'))
if os.environ.get('SHOPDBG'): import atexit; atexit.register(shoplist)      # the list for paving and hedges, written at the end
def rim(o, d, h, flank=False): return any(rim1(o, d, h, flank, t, True) for t in (.35, .6, .8, 1.2, 1.5)) or any(rim1(o, d, h, flank, t) for t in (.35, .8, 1.5))
def rim1(o, d, h, flank, tol, nojog=False):                                 # slopes rising d metres inwards from the open sides, with a flat top nobody sees: mansards, and roofs too deep for a ridge
    q = o.q.simplify(tol); q = q if q.geom_type == 'Polygon' and q.area > .9 * o.q.area else o.q; R_ = orient(q); n = len(R_); sl = []
    for i in range(n):
        a, b = R_[i], R_[(i + 1) % n]; L = LineString([a, b]); w = 0
        for e in o.E:
            if e.code >= 2 or flank and e.code == 1: w += LineString([e.a, e.b]).buffer(.4).intersection(L).length
        k_ = getattr(o, 'only', None); sl.append(w > .5 * L.length and (k_ is None or abs(math.cos(math.atan2(b[1] - a[1], b[0] - a[0]) - k_)) > .8))
    if nojog:                                                # a short step in a wall would carry its own slope: a slab standing up out of the roof
        for i in range(n):
            (ax, ay), (bx, by), (cx_, cy_), (dx_, dy_) = R_[i - 1], R_[i], R_[(i + 1) % n], R_[(i + 2) % n]
            if sl[i] and math.dist(R_[i], R_[(i + 1) % n]) < 1.3 and (bx - ax) * (dx_ - cx_) + (by - ay) * (dy_ - cy_) > .8 * math.dist(R_[i - 1], R_[i]) * math.dist(R_[(i + 1) % n], R_[(i + 2) % n]): return False
    for _ in range(6):
        W = []
        for i in range(n):
            p, v, r = R_[i - 1], R_[i], R_[(i + 1) % n]; D = []
            for (a, b), k in (((p, v), sl[i - 1]), ((v, r), sl[i])): l = math.dist(a, b); D.append(((b[1] - a[1]) / l, -(b[0] - a[0]) / l, d if k else 0.))
            (a1, b1, d1), (a2, b2, d2) = D; c = a1 * b2 - a2 * b1
            if abs(c) < .12: m = max(d1, d2); W.append((v[0] - a1 * m, v[1] - b1 * m))
            else: W.append((v[0] + (-d1 * b2 + d2 * b1) / c, v[1] + (-a1 * d2 + a2 * d1) / c))
        t = Polygon(W); ok = t.is_valid and t.area > 2 and t.exterior.is_ccw and o.q.buffer(.5).contains(t) and all((W[(i + 1) % n][0] - W[i][0]) * (R_[(i + 1) % n][0] - R_[i][0]) + (W[(i + 1) % n][1] - W[i][1]) * (R_[(i + 1) % n][1] - R_[i][1]) > -1e-6 for i in range(n))
        if ok: break
        d *= .72; h *= .86
    if not ok or not any(sl): return False
    ev = o.eaves; o.roofs = [[(*R_[i], ev), (*R_[(i + 1) % n], ev), (*W[(i + 1) % n], ev + h), (*W[i], ev + h)] for i in range(n) if sl[i]] + [[(*w, ev + h) for w in W]]
    o.multi = False; o.kind = 'hipped'; o.top = ev + h; o.rim = True; return True
def retop(o, ov):
    rt_ = ov.get('roofType', 'keep'); had = bool(o.roofs)
    if 'eaves' in ov or 'storeys' in ov:
        e = ov.get('eaves') or ov['storeys'] * FLOOR[o.style] + (.25 if o.style in (VIC, EDW) else .1); lz = getattr(o, 'laser', None)
        if lz and 'eaves' not in ov and 2.35 * ov['storeys'] < lz < 3.6 * ov['storeys'] + .6: e = lz                       # counted floors, measured height
        d = e - o.eaves; o.roofs = [[(x, y, z + d) for x, y, z in g] for g in o.roofs]; o.rg = [tuple((x, y, z + d) for x, y, z in s) for s in o.rg] if o.rg else o.rg; o.eaves = e; o.top += d
    if ov.get('mansard'): M = ov['mansard']; o.ov['rim'] = 1; f = o.front; o.only = math.atan2(f.b[1] - f.a[1], f.b[0] - f.a[0]) if M.get('ends') == 'gable' and f is not None else None; return rim(o, M.get('in', 1.1), M.get('h', 3), M.get('flank', False)) or print('mansard failed', bido(o))
    if rt_ == 'keep' and 'pitch' not in ov: return
    p = ov.get('pitch', 35); f = o.front; a = math.atan2(f.b[1] - f.a[1], f.b[0] - f.a[0]) if f is not None else o.ang
    if ov.get('ridge') == 'across': a += math.pi / 2
    if isinstance(ov.get('ridge'), (int, float)): a = math.radians(ov['ridge'])                                         # the ridge's own bearing, for a house behind that faces no street
    if rt_ == 'flat': o.roofs = []; o.multi = False; o.kind = 'flat'; o.top = o.eaves; return
    c = (-math.sin(a), math.cos(a)); s = [x * c[0] + y * c[1] for x, y in o.ring]; rise = (max(s) - min(s)) / 2 * math.tan(math.radians(p)); o.multi = False
    if ov.get('rim') is not False and (rise > ov.get('maxrise', 5.2) or o.q.area < .8 * o.q.minimum_rotated_rectangle.area) and o.q.area > 60 and rim(o, 3.8 / math.tan(math.radians(p)), 3.8): return
    rise = min(rise, ov.get('maxrise', 5.2))
    if rt_ == 'hip' or rt_ == 'keep' and o.kind == 'hipped':
        g = hip(o.ring, o.eaves, min(rise, 6))
        if g: o.roofs = g; o.kind = 'hipped'; o.top = o.eaves + rise
        else: set_wings(o, p)
    else: o.roofs = gable(o.ring, a, o.eaves, rise); o.kind = 'gabled'; o.top = o.eaves + rise; o.ang = a
for o in bodies:                                             # two floors need more height than the source gives many small houses
    if not o.upper and not o.rear and not o.shop and o.bid not in stacked and o.style in (VIC, EDW, THIRTIES) and 3.7 < o.eaves < 5.1 and o.q.area > 42 and o.front is not None and near110.contains(o.q.centroid): retop(o, dict(eaves=5.2 if o.style == THIRTIES else 5.6))
# ---- roofs as the laser survey measured them (data/survey/roofs.json.gz, read with data/survey/CORRECTIONS.md): eaves, ridge, form
byb = collections.defaultdict(list); lst = collections.Counter(); PITCHED = ('gabled', 'hipped', 'skillion', 'half_hip_or_cross', 'multi_gable', 'valley')
for o in bodies: byb[o.bid].append(o)
def laser(o):                                                # the record for this body, if it can be trusted for it
    r = LF.get(o.src)
    if r is None or o.upper or o.rear or o.q.area < 26 or getattr(o, 'cutpiece', False) or getattr(o, 'split', False) or o.bid in stacked or o.q.area < .6 * sum(w.q.area for w in byb[o.bid]): return None
    sl = LASER['slopes'].get('%s:%d' % o.src); f = r['form']
    if f == 'flat': return (r, 'flat') if sl is not None and sl < .22 and r['ridge'] > 2.2 else None                   # many "flat" roofs in the survey are really pitched
    if f not in PITCHED or not 1.0 < r['ridge'] - r['eaves'] < 7 or r['eaves'] < 2 or sl is not None and sl < .25: return None
    return r, f
for g in G.values():
    g = [o for o in g if not o.upper and not o.rear]; L_ = [(o, laser(o)) for o in g]; got = [(o, m) for o, m in L_ if m]; pit = [(o, r) for o, m in got for r, f in [m] if f != 'flat']
    if not got: continue
    ev = float(np.median([r['eaves'] for o, r in pit])) if len(pit) > 1 else None; ri = float(np.median([r['ridge'] - r['eaves'] for o, r in pit])) if len(pit) > 1 else None; vote = collections.Counter(r['form'] for o, r in pit)
    for o, m in L_:
        if not m:                                            # no good reading of its own: take the row's height when it is one of the row
            if ev is not None and len(pit) >= max(2, len(L_) * .5) and o.roofs and .15 < abs(o.eaves - ev) < 1.6 and o.src not in ADDED and not getattr(o, 'split', False) and o.bid not in stacked and not getattr(o, 'cutpiece', False): retop(o, dict(eaves=max(ev, 4.9) if 3.9 < ev < 4.9 and o.q.area > 42 else ev)); lst['from the row'] += 1
            continue
        r, f = m
        if o.src in ADDED: continue
        if f == 'flat':
            if o.roofs and (not o.fixed or r['conf'] < .7): lst['flat, kept pitched'] += 1; continue
            o.roofs = []; o.rg = None; o.multi = False; o.kind = 'flat'; o.top = o.eaves = r['ridge']; lst['flat'] += 1; continue
        e, h = r['eaves'], r['ridge'] - r['eaves']
        if ev is not None and abs(e - ev) < .8 and abs(h - ri) < 1.2: e, h = ev, ri
        if 3.9 < e < 4.9 and o.q.area > 42: h = max(1., h - (4.9 - e)); e = 4.9                                           # two floors: the survey reads the drooping edge of the tiles
        want = 'gabled' if f in ('gabled', 'skillion') else 'hipped'
        if len(pit) >= 3 and vote['gabled'] > len(pit) * .5: want = 'gabled'
        a = o.ang; ax = r.get('ridge_dir')
        if ax is not None:                                   # the measured ridge, squared to the walls
            w = max((x for x in o.E if x.l > 2.5), key=lambda x: x.l, default=None)
            if w is not None: b0 = math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]); ax = b0 + round((ax - b0) / (math.pi / 2)) * math.pi / 2
        turned = ax is not None and f == 'gabled' and o.kind == 'gabled' and abs(math.sin(ax - a)) > .7 and r['conf'] > .7
        if o.roofs and not turned and (o.kind == want or o.kind == 'pieces' or o.multi or f in ('skillion', 'half_hip_or_cross', 'multi_gable', 'valley') or r['conf'] < .7 and not o.fixed):      # right shape: stretch it to the measured heights
            z1 = max(z for g_ in o.roofs for x, y, z in g_); k_ = h / max(z1 - o.eaves, .4) if z1 - o.eaves > .4 else 1; k_ = min(max(k_, .4), 2.2); z_ = lambda z: e + (z - o.eaves) * k_
            o.roofs = [[(x, y, z_(z)) for x, y, z in g_] for g_ in o.roofs]; o.rg = [tuple((x, y, z_(z)) for x, y, z in s) for s in o.rg] if o.rg else o.rg; o.eaves = e; o.top = max(z for g_ in o.roofs for x, y, z in g_); lst['heights'] += 1; continue
        old = o.roofs, o.eaves, o.top, o.kind, o.multi, o.rg; o.eaves = e; o.multi = False; o.rg = None; fl_ = quadlike(o.q)
        if want == 'hipped': g_ = hip(o.ring, e, h) if fl_ else None
        else: g_ = gable(o.ring, ax if ax is not None else a, e, h) if fl_ or o.q.area < 90 else None
        if g_: o.roofs = g_; o.kind = want; o.top = e + h; o.ang = ax if ax is not None and want == 'gabled' else a
        elif not set_wings(o, r.get('pitch') if 20 < (r.get('pitch') or 0) < 55 else 34): o.roofs, o.eaves, o.top, o.kind, o.multi, o.rg = old; lst['shape not built'] += 1; continue
        if o.cov == 'flat': o.cov = 'slate'
        o.laserpitch = r.get('pitch'); lst['new ' + want if old[0] else 'flat to ' + want] += 1
    for o, m in got: o.laser = o.eaves
print('laser roofs', dict(lst))
HEX = re.compile('#[0-9a-fA-F]{6}'); NAMED = dict(black='#1c1c1e', white='#efeeea', cream='#e8dfc6', grey='#8c8f92', navy='#1f2a4c', blue='#2b57a0', green='#2c5a3e', red='#a8302a', yellow='#dcb43c', turquoise='#5fb7b4', brown='#5a4030', maroon='#5c2226', striped=None)
def colour(t):
    m = HEX.search(str(t or ''))
    if m: return m.group(0)
    return next((v for w in re.findall('[a-z]+', str(t or '').lower()) for k, v in NAMED.items() if w == k and v), 0)
def polish(o, ov):                                           # free-text survey fields -> the few the mesher understands
    x = ov.get('extra') or {}; sv = ov.get('survey') or {}; O = o.ov; stripe = 'stripe' in json.dumps(x).lower() + str(ov.get('note', '')).lower()
    if x and O.get('bandColour') and not stripe: O['course'] = O.pop('bandColour')                       # a survey names the colour of one course per floor, not of striped brick
    t = O.get('turret')
    if t and t['h'] > 5: O['turret'] = {**t, 'h': round(max(1.4, min(3.2, t['h'] - (ov.get('eaves') or o.eaves) - .25)), 1), 'cap': 'dome'}      # and the height of a turret from the ground
    pre = O.get; el = x.get('elevation')
    for k in ('extra', 'survey', 'confidence', 'elevation', 'mansardNote'): O.pop(k, None)
    rc = x.get('roofColour') or sv.get('roofColour')
    if rc and HEX.search(str(rc)): O['roofColour'] = HEX.search(rc).group(0)
    if str(x.get('windowHeads', '')).startswith('round') and 'top floor' not in str(x['windowHeads']): O['heads'] = 'round'
    if 'round' in str(x.get('dormerShape', '')): O['dormers'] = {**O.get('dormers', {}), 'kind': 'round'}
    if x.get('basementWindows'): O['basement'] = 1
    if HEX.search(str(x.get('bayColour', ''))) and O.get('bays'): O['bays'] = [{**b, 'colour': x['bayColour']} for b in O['bays']]
    if 'mansard' in str(x.get('roof', '')) and 'mansard' not in O and 'mansard' not in ov: O['mansard'] = ov['mansard'] = dict(h=3.2, **{'in': 1.5})
    el = ov.get('front_wall') or (isinstance(el, dict) and el.get('wall'))
    if el:
        a, b = el[0], el[-1]; m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); e = min((e for e in o.E if e.l > 1.5), key=lambda e: math.dist(e.m, m) + abs(e.l - math.dist(a, b)) * .3, default=None)
        if e is not None:
            if e.code < 3: e.code = 4; e.kerb = kerb(Point(e.m)); e.street = o.front.street if o.front is not None else ''
            o.front = e
    for sd in ov.get('sides') or []:                         # other elevations: {"wall": [[x, y], [x, y]], "floors", "bays", "door", "wallColour"}
        m = ((sd['wall'][0][0] + sd['wall'][1][0]) / 2, (sd['wall'][0][1] + sd['wall'][1][1]) / 2); e = min((e for e in o.E if e.l > (1.5 if math.dist(*sd['wall']) > 1.5 else .15)), key=lambda e: math.dist(e.m, m)); e.side = {k: v for k, v in sd.items() if k != 'wall'}; e.code = max(e.code, 4); e.kerb = kerb(Point(e.m))
    O.pop('sides', None); sf = ov.get('shopfront')
    if isinstance(sf, list): O['sf'] = [[colour(u.get('fasciaColour') or u.get('fascia') or (sv.get('fascia') if len(sf) == 1 or not isinstance(sv.get('fascia'), list) else 0)), colour(u.get('letterColour') or u.get('lettering')), colour(u.get('frame')), colour(u.get('stallColour') or u.get('stall') or sv.get('stallRiser')), (colour(u.get('awning') or sv.get('awning')) or '#4a4c50') if (u.get('awning') or sv.get('awning')) and not re.search('retracted|none|strip$|cassette', str(u.get('awning') or sv.get('awning'))) else 0, 1 if 'strip' in str(u.get('awning')) else 0] for u in sf]
FD = (.74, .82, .86, .9, .78, .95)                          # depth of the shop fascias in Broad Street and the High Street, m: measured on twelve dash camera frames (median .29 of the height of the shopfront)
lost = []
for ov in OV:
    if 'to' in ov: ln = LineString([ov['at'], ov['to']]); hit = [bodies[j] for j in tr.query(ln.buffer(9)) if bodies[j].q.centroid.distance(ln) < 9]
    elif 'at' in ov: hit = [bodies[j] for j in tr.query(Point(ov['at'])) if bodies[j].q.distance(Point(ov['at'])) < .6]
    else: hit = [idx[ov['id']]] if ov.get('id') in idx else []
    hit = [o for o in hit if o.q.area > 24 or 'to' not in ov]
    if not hit: lost.append(ov.get('id') or ov.get('at')); continue
    used += 1
    jobs = []
    for o in hit:                                            # a shop standing forward of its house takes the shopfront, the house keeps the rest
        sl = getattr(o, 'front_of', None)
        if sl is not None and ov.get('shopfront'):
            jobs.append((sl, {**{k: ov[k] for k in ('wall', 'wallColour', 'trim', 'shopfront', 'survey') if k in ov}, 'style': 'parade', 'storeys': 1, 'eaves': sl.eaves, 'roofType': 'flat', 'parapet': .25, 'floors': [[]], 'chimneys': 0}))
            jobs.append((o, {**ov, 'shopfront': False, 'floors': [[]] + list(ov.get('floors') or [[], 2])[1:], 'front': {'boundary': 'open', 'path': False, 'drive': False}}))
        else: jobs.append((o, ov))
    for o, ov in jobs:
        o.ov = {**getattr(o, 'ov', {}), **{k: v for k, v in ov.items() if k not in ('at', 'to', 'id', 'note', 'set')}}
        polish(o, ov)
        if 'style' in ov: o.style = STYLES[ov['style']]
        if 'wall' in ov: o.wall = WALLS[ov['wall']]
        if 'roof' in ov: o.roof = dict(slate=SLATE, clay=CLAY, felt=FELT)[ov['roof']]
        if 'shopfront' in ov: o.shop = bool(ov['shopfront']) and o.front is not None
        if ov.get('shopfront') and o.front is not None and o.front.kerb > 8.9: o.front.away = o.front.kerb; o.front.kerb = 8.9
        if 'shopfront' in ov and ov['shopfront']: o.ov['shops'] = [SIGNN.index(u['name']) if u.get('name') in SIGNN else ([i for i, k in enumerate(SIGNK[:117]) if k == u.get('kind')] or [-1])[(int(mid0(o).x) + n_) % max(1, SIGNK[:117].count(u.get('kind')))] for n_, u in enumerate(ov['shopfront'])]
        if not o.upper: retop(o, ov)
def reparty(o):                                          # heights have changed since the walls were sorted: show again what now stands above a neighbour
    for e in o.E:
        if e.code != 0 or e.l < 1: continue
        cov = []
        for t in (.2, .5, .8):
            P = Point(e.a[0] + (e.b[0] - e.a[0]) * t + e.n[0] * .45, e.a[1] + (e.b[1] - e.a[1]) * t + e.n[1] * .45); z = [(bodies[j].top, bodies[j].eaves) for j in tree2.query(P) if bodies[j] is not o and bodies[j].q.contains(P)]; cov.append(max(z, default=(0, 0)))
        if min(cov)[0] > 0 and (o.top > min(cov)[0] + .6 and o.eaves > min(c[1] for c in cov) + .4): e.code = 1; e.low = min(c[1] for c in cov); e.over = o.eaves - e.low > 2.2 and e.l > 2.4
tree2 = STRtree([o.q for o in bodies]); [reparty(o) for o in bodies if not o.upper]
print('overrides', len(OV), 'used', used, '' if QUICK else ('no such building:', lost))
# ---- write
def roofz(o, x, y):
    P = Point(x, y); best = None
    for f in o.rp:
        d = f[0].distance(P)
        if best is None or d < best[0]: best = (d, f)
    a, b, c = best[1][1]; return a * x + b * y + c
def prep(o):
    o.rp = []; keep = []
    if o.multi: o.rp = None; return
    for f in o.roofs:
        q = Polygon([(x, y) for x, y, z in f])
        if q.area < .15: continue
        if not q.is_valid: q = q.buffer(0)
        M = np.array([[x, y, 1] for x, y, z in f]); s = np.linalg.lstsq(M - [f[0][0], f[0][1], 0], np.array([z for *_, z in f]), rcond=None)[0]; o.rp.append((q, (s[0], s[1], s[2] - s[0] * f[0][0] - s[1] * f[0][1]))); keep.append(f)
    o.roofs = keep
def ridges(o):
    out = []; seen = set(); bd = o.q.exterior
    for f in o.roofs:
        n = len(f)
        for i in range(n):
            p, q = f[i], f[(i + 1) % n]; l = math.dist(p[:2], q[:2])
            if l < .8: continue
            m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            if bd.distance(Point(m)) < .2: continue
            k = (round(m[0] / .5), round(m[1] / .5))
            if any((k[0] + a, k[1] + b) in seen for a in (-1, 0, 1) for b in (-1, 0, 1)): continue
            u = ((q[1] - p[1]) / l * .4, -(q[0] - p[0]) / l * .4); mz = (p[2] + q[2]) / 2
            if roofz(o, m[0] + u[0], m[1] + u[1]) + roofz(o, m[0] - u[0], m[1] - u[1]) < 2 * mz - .06: seen.add(k); out.append((p, q))
    return out
FR = []                                                      # garden walls and hedges already placed by tools/nature_place.py
for k_ in sorted({o.key for o in bodies}):
    p_ = os.path.join(ROOT, 'game/data/nature', k_ + '.json.gz')
    if os.path.exists(p_):
        cx_, cy_ = map(int, k_.split('_'))
        for f_ in json.load(gzip.open(p_)).get('f', []): FR.append(LineString([(cx_ * 250 + f_[i] / 10, cy_ * 250 + f_[i + 1] / 10) for i in range(3, len(f_), 2)]))
ft = STRtree(FR)
roster = []; MAINHW = ('trunk', 'primary', 'secondary', 'tertiary')
# the carriageway as the ground bake draws it now (kerbs from net_common.World and game/data/net/patch.json.gz), by 250 m cell
sys.path.insert(0, os.path.join(ROOT, 'tools')); import net_common; NW = net_common.World(); _ro = {}
PATCH = [q.buffer(0) for q in (Polygon(pts(p_)) for p_ in rd('game/data/net/patch.json.gz') if len(p_) >= 6)]; PTREE = STRtree(PATCH)
def carriageway(c):
    if c not in _ro: b = (c[0] * 250 - 1, c[1] * 250 - 1, c[0] * 250 + 251, c[1] * 250 + 251); _ro[c] = unary_union([NW.surface(b)] + [PATCH[i].intersection(box(*b)) for i in PTREE.query(box(*b))])
    return _ro[c]
def kerbline(f, t0, t1, far=30):                               # how far straight out from the front wall the nearest kerb is, between t0 and t1 metres along the front
    P = lambda t, d: (f.a[0] + (f.b[0] - f.a[0]) * t / f.l + f.n[0] * d, f.a[1] + (f.b[1] - f.a[1]) * t / f.l + f.n[1] * d); q = Polygon([P(t0, .1), P(t1, .1), P(t1, far), P(t0, far)]); m = far; x0, y0, x1, y1 = q.bounds
    for cx in range(int(x0 // 250), int(x1 // 250) + 1):
        for cy in range(int(y0 // 250), int(y1 // 250) + 1):
            g = carriageway((cx, cy)).intersection(q)
            if not g.is_empty: m = min(m, min((v[0] - f.a[0]) * f.n[0] + (v[1] - f.a[1]) * f.n[1] for v in shapely.get_coordinates(g)))
    return m
GR = {}; HARD = {0, 1, 2, 3, 4, 5, 6, 12}                   # kinds in the ground raster (tools/ground_bake.py): road, service road, kerb, flags, town paving, tarmac, brick, concrete
def ground(x, y):
    k = (int(x // 250), int(y // 250))
    if k not in GR:
        f_ = os.path.join(ROOT, 'game/data/ground/%d_%d.bin.gz' % k); GR[k] = None
        if os.path.exists(f_): b = gzip.open(f_).read(); e = len(b) - int(np.frombuffer(b[:44], '<u4')[9]); GR[k] = np.frombuffer(b[e - 250000:e], 'u1').reshape(500, 500)
    return -1 if GR[k] is None else int(GR[k][int((y - k[1] * 250) * 2), int((x - k[0] * 250) * 2)])
def paved(f, d):                                            # is the front paved already in the ground? then no path or drive of our own goes on top
    q = [ground(f.a[0] + (f.b[0] - f.a[0]) * t + f.n[0] * e, f.a[1] + (f.b[1] - f.a[1]) * t + f.n[1] * e) in HARD for t in (.1, .3, .5, .7, .9) for e in (.6, d * .5, max(.6, d - .5))]
    return sum(q) >= 11
def reach(f, d):                                             # how far out from the wall the first paving lies, at five places along the front (dm, -1: none); None where the plain depth d is right or the ground is not known
    R = []
    for t in (0, .25, .5, .75, 1):
        t = min(max(t, .06), .94); x, y = f.a[0] + (f.b[0] - f.a[0]) * t, f.a[1] + (f.b[1] - f.a[1]) * t; v = -1
        run = 0
        for i in range(2, int((d + 9) * 4)):                 # a strip narrower than 1.25 m is not the pavement
            g = ground(x + f.n[0] * i / 4, y + f.n[1] * i / 4)
            if g < 0: return None
            run = run + 1 if g in HARD else 0
            if run == 5: v = int(round((i - 4) * 2.5 + 2)); break
        R.append(v)
    return None if all(v >= 0 and abs(v - d * 10) < 6 for v in R) else R
OPEN_ = MultiPoint([m['at'] for m in MOVES if m.get('open')] or [(1e6, 1e6)])
def plot(o, f, z0):                                          # what lies between the front wall and the footway
    if f is None or o.upper or o.shop: return 0
    cap = getattr(o, 'ov', {}).get('front', {}).get('depth', 99); kl = min(kerbline(f, -.2, f.l + .2), cap + 1.2); d = min(f.kerb - 2.4, kl - 1.2)
    if d < .8 or d > 26: return 0
    if getattr(o, 'moved', 0) > 0 and (d - o.moved < .8 or Point(f.m).distance(OPEN_) < 3): return 0      # set back from the edge of the footway: the paving runs up to the house, no garden appears from nowhere
    u = ((f.b[0] - f.a[0]) / f.l, (f.b[1] - f.a[1]) / f.l); P = LineString([(f.a[0] + f.n[0] * d, f.a[1] + f.n[1] * d), (f.b[0] + f.n[0] * d, f.b[1] + f.n[1] * d)]); iv = []; far = []
    for j in ft.query(P.buffer(2.5)):
        g = FR[j]; c = list(g.coords); a, b = c[0], c[-1]; l = math.dist(a, b)
        if l < .3 or abs(((b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1]) / l) < .8: continue
        t = [(q[0] - f.a[0]) * u[0] + (q[1] - f.a[1]) * u[1] for q in c]; iv.append((min(t), max(t))); far += [(q[0] - f.a[0]) * f.n[0] + (q[1] - f.a[1]) * f.n[1] for q in c]
    z = int(round((height(f.m[0] + f.n[0] * d, f.m[1] + f.n[1] * d) + .1 - z0) * 100)); iv.sort()
    if d < .8: return 0
    if not iv: return [dm(d), z, -1, -1]
    if min(far) > 1: d = min(sum(far) / len(far) + .15, kl - 1.2)
    gaps = []; e = -1.5
    for a, b in iv + [(f.l + 1.5, 0)]:
        if a - e > .8: gaps.append((max(e, -1.5), a))
        e = max(e, b)
    gaps = [g for g in gaps if g[0] < f.l - .5 and g[1] > .5] or [(f.l / 2 - .5, f.l / 2 + .5)]; g = max(gaps, key=lambda g: min(g[1], f.l) - max(g[0], 0))
    if g[0] < -.2 or g[1] > f.l + .2: d = min(d, kerbline(f, g[0] - .1, g[1] + .1) - 1.2)      # a gate past the corner of the house
    return [dm(d), z, dm(g[0]), dm(g[1])] if d >= .8 else 0
def names(R=150.):                                            # no name twice within R metres on the whole map: the trade is kept where it can be, then a near trade, then any; with no name left the shops of one house become one
    TOWN = [('Teddington', -1700, -700, 650, 600)]; NEAR = {0: (7, 8), 1: (11, 12), 2: (15,), 3: (5, 13, 9), 5: (3, 13), 6: (7, 0), 7: (6, 0, 8), 8: (0, 7), 9: (3, 14), 10: (14, 3), 11: (1, 12), 12: (11, 13), 13: (3, 5), 14: (13, 10), 15: (2, 13)}
    ban = lambda s, x, y: any(t in SIGNN[s] and not (x0 < x < x1 and y0 < y < y1) for t, x0, y0, x1, y1 in TOWN); G = collections.defaultdict(list); c_ = lambda x, y: (int(x // R), int(y // R)); st_ = collections.Counter()
    def used(x, y):
        a, b = c_(x, y); return {s for i in (-1, 0, 1) for j in (-1, 0, 1) for X_, Y_, s in G[a + i, b + j] if math.hypot(X_ - x, Y_ - y) < R}
    PUB = [k for k, v in enumerate(SIGNK) if v == 4]; at4 = collections.defaultdict(list)      # public houses: every name as far as possible from the last place it was used
    def put(x, y, s): G[c_(x, y)].append((x, y, s)); at4[s].append((x, y))
    L_ = []
    for o in bodies:
        v = getattr(o, 'ov', {}); f = o.front
        if v.get('inn'): put(o.q.centroid.x, o.q.centroid.y, v['inn']['name'])
        if not o.shop or f is None: continue
        n = len(v['shops']) if v.get('shops') else max(1, round((o.len0 if getattr(o, 'moved', 0) else f.l) * v.get('shopTo', 1) / 5.6)); told = [u.get('name') in SIGNN for u in v['shopfront']] if isinstance(v.get('shopfront'), list) else [False] * n
        a = f.l * v.get('shopFrom', 0); w = f.l * v.get('shopTo', 1) / n; P = [(f.a[0] + (f.b[0] - f.a[0]) * (a + w * (i + .5)) / f.l, f.a[1] + (f.b[1] - f.a[1]) * (a + w * (i + .5)) / f.l) for i in range(n)]
        if getattr(o, 'moved', 0): P = [(x + f.n[0] * o.moved, y + f.n[1] * o.moved) for x, y in P]      # the name goes by the old place, so that it stays
        S = list(v.get('shops') or [-1] * n); told = (told + [False] * n)[:n]; L_.append((o, P, S, told))
    KN = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'survey', 'shop_names.json'); kept = {(a, b): (k, n) for a, b, k, n in json.load(open(KN))} if os.path.exists(KN) and not os.environ.get('NAMES_DUMP') else {}; asked = []      # published names by place: a shop that asks for the same trade as before keeps its name whatever changes around it
    def keepname(o, p, s):                                   # a trade set from a photo must still be the same; one drawn by lot for a shop without a trade on the map may differ
        k = kept.get((dm_(p[0]), dm_(p[1]))); return k[1] if k and (not isinstance(getattr(o, 'ov', {}).get('shopfront'), list) or k[0] == (SIGNK[s] if s >= 0 else -1)) else None
    dm_ = lambda v: int(round(v * 2)); L_ = [(o, P, [s if t else (lambda m: s if m is None else m)(keepname(o, p, s)) for p, s, t in zip(P, S, told)], told, [keepname(o, p, s) is not None and not t for p, s, t in zip(P, S, told)], S) for o, P, S, told in L_]
    crowd = {id(q[0]): 0 for q in L_}; T_ = STRtree([Point(q[1][0]) for q in L_])
    for q in L_: crowd[id(q[0])] = sum(len(L_[k][1]) for k in T_.query(Point(q[1][0]).buffer(R)))
    for o, P, S, told, kp, S0 in sorted(L_, key=lambda q: (not any(q[3]), not any(q[4]), -(crowd[id(q[0])] > 80), q[1][0][0] // 150, q[1][0][1])):     # the crowded streets first
        out = []; tight = crowd[id(o)] > 80
        for i, (p, s, t) in enumerate(zip(P, S, told)):
            if i and s >= 0 and S[i - 1] >= 0 and told[i - 1] == t and (S[i - 1] == s and (t or SIGNK[s] in (4, 8)) or not t and SIGNK[s] == SIGNK[S[i - 1]] == 4): out.append((out[-1] or 0) % 1000 + 1000 if out[-1] is not None else None); st_['one shop over several units'] += 1; continue      # a department store, supermarket or public house
            if s in PUB and s < 117 and not kp[i]: s = min((k for k in PUB if not ban(k, *p)), key=lambda k: (-min([math.hypot(a - p[0], b - p[1]) for a, b in at4[k]] + [9e3]), zlib.crc32(('%.0f %.0f %d' % (*p, k)).encode()))); st_['public house'] += 1; out.append(s); put(*p, s); continue
            U_ = used(*p); free = [k for k in range(117) if k not in U_ and (SIGNK[k] != 4 or s >= 0 and SIGNK[s] == 4) and not ban(k, *p)]
            if s >= 0 and (s in free or kp[i] and s not in U_): pass
            else:
                kd = SIGNK[s] if s >= 0 else None; c = [k for k in free if SIGNK[k] == kd]; why = 'same trade'
                if not c and kd in NEAR: c = [k for k in free if SIGNK[k] in NEAR[kd]]; why = 'near trade'
                if not c: c = free; why = 'any trade' if kd is not None else 'free'
                if not c: st_['joined'] += 1; out.append(None); continue
                s = min(c, key=lambda k: zlib.crc32(('%.0f %.0f %d' % (*p, k)).encode())); st_[why] += 1
            out.append(s); put(*p, s)
        asked += [[dm_(p[0]), dm_(p[1]), SIGNK[s0] if s0 >= 0 else -1, s % 1000] for p, s0, s in zip(P, S0, out) if s is not None and s < 1000]
        keep = [s for s in out if s is not None]
        if not keep: st_['HOUSE WITHOUT A NAME'] += 1; keep = [next((k for k, v in enumerate(SIGNN) if v == 'Lease of Life'), 0)]
        o.ov = {**getattr(o, 'ov', {}), 'shops': keep}
        if len(keep) < len(out) and 'sf' in o.ov: o.ov['sf'] = [v for v, s in zip(o.ov['sf'], out) if s is not None]
    if os.environ.get('NAMES_DUMP'): json.dump(sorted(asked), open(os.environ['NAMES_DUMP'], 'w'), separators=(',', ':'))
    print('shop names', dict(st_), 'units', sum(len(q[1]) for q in L_))
names()
cells = collections.defaultdict(list); fronts = []; dm = lambda v: int(round(v * 10)); stat = collections.Counter()
special = []
for name, x, y, *more in SPECIAL:
    P = Point(x, y); hit = [o for o in bodies if o.q.distance(P) < .5]
    if not hit: print('special', name, 'NOT FOUND'); continue
    o0 = max(hit, key=lambda o: o.q.area); b = [o for o in bodies if o.bid in {o.bid for o in hit}] if not more else [min(hit, key=lambda o: o.q.area)] + [o for p in more for o in bodies if o.q.contains(Point(p)) and o.q.area < 215]
    if more: o0 = b[0]
    special.append((name, o0, b)); print('special', name, 'area', round(o0.q.area), 'top', o0.top, 'parts', len(b))
gone = {}
base0 = {}
for o in sorted(bodies, key=lambda o: o.q.area):
    if o.front is not None and not o.upper: base0[o.bid] = height(*o.front.m) + (.12 if o.front.kerb < 6 else 0)
# a running shop number per street, so no name comes back within 100 doors
shops = sorted((o for o in bodies if o.shop), key=lambda o: (o.front.street, int(mid0(o).x // 400), mid0(o).x + mid0(o).y)); k = 0
units = lambda o: max(1, sum(max(1, round(e.l / 5.6)) for e in o.E if e.code >= 3 and e.kerb < 9 and e.l > 2.4))
# numbers once given stay with the place (tools/survey/shop_numbers.json: x, y, number), so a new shop, a cut or a bake of a few cells renames no other; a shop not in the list gets the next free number
_f = os.path.join(ROOT, 'tools/survey/shop_numbers.json'); SN = json.load(open(_f)) if os.path.exists(_f) else []; near_ = STRtree([Point(p[0], p[1]) for p in SN]); given = {}
for i, o in enumerate(shops):
    for j in near_.query(mid0(o).buffer(4)):
        d = mid0(o).distance(Point(SN[j][0], SN[j][1]))
        if d < 4: given.setdefault(i, []).append((d, int(j)))
used_ = set(); k = max([p[2] + p[3] for p in SN], default=0); added = 0
for d, i, j in sorted((d, i, j) for i, v in given.items() for d, j in v):
    if hasattr(shops[i], 'sn') or j in used_: continue
    shops[i].sn = SN[j][2]; used_.add(j)
for o in shops:
    if not hasattr(o, 'sn'): o.sn = k; n = units(o); SN.append([round(mid0(o).x, 1), round(mid0(o).y, 1), k, n]); k += n; added += 1
if added and not os.environ.get('BUILDINGS_OUT') or not os.path.exists(_f): open(_f, 'w').write('[\n' + ',\n'.join(json.dumps(p) for p in SN) + '\n]\n')
print('shop units', k, 'new shops', added)
for name, o0, b in special:
    for i in b: gone[id(i)] = (name, o0)
# things that stand free of any footprint: name, a small ring for the clash checks, and a function of the ground height giving their own numbers
def free_(name, x, y, r, extra=None):
    cx, cy = int(x // 250), int(y // 250); X, Y = cx * 250, cy * 250; z0 = height(x, y)
    cells['%d_%d' % (cx, cy)].append([0, 0, 0, 7, int(round(z0 * 100)), 0, 0, 40, 1, 0, [v for a, b in ((-r, -r), (r, -r), (r, r), (-r, r)) for v in (dm(x + a - X), dm(y + b - Y))], [], [], [], name, 0, [X, Y], extra(z0) if extra else []])
cm = lambda v: int(round(v * 100))
free_('gates', -767.7, -2837.2, .6); free_('kewwall', -1954.6, -1476.7, .4); free_('lantern', 1934.5, 3627.6, 1); free_('dome', 1896.4, 3489, 1.5)
def lamps_(z0):                                              # on the parapet, 9.65 m from the middle of the deck; a second lamp stands outside the first at both ends
    v = []
    for t, k in ((25.4, 9.65), (25.4, 12.2), (50.5, 9.65), (89.5, 9.65), (114.6, 9.65), (114.6, 12.2)):
        x, y = -817.3 - .4220 * (t - 17.7), -2889.3 - .9066 * (t - 17.7)
        for s in (1, -1): v += [dm(x + s * .9066 * k), dm(y - s * .4220 * k), cm(height(x, y) + 1.05 - z0)]
    return v
free_('lamps', -846, -2949, 1.5, lamps_)
def footbr_(z0):
    road = max(height(3129.8 + 5.2 * t / 38, 4210.6 - 38.2 * t / 38) for t in range(39)); return [cm(road + 5.75 - z0), cm(height(3135, 4214) - z0), cm(height(3132.4, 4191.5) - z0), cm(height(3126, 4172) - z0)]
free_('footbr', 3132.4, 4191.5, 1, footbr_)
PLOTS = [(Point(h_['at']), h_['plot']) for h_ in json.load(open(os.path.join(ROOT, 'tools/survey/plot_depths.json')))['houses']]
# petrol stations: colour (0 blue, 1 red, 2 red with a price pillar, 3 orange with a price sign), top above the ground in cm, islands, outline anticlockwise; outlines and heights from the laser and the map
def forec_(x, y, col, top, isl, ring): free_('forec', x, y, 1.2, lambda z0: [col, top, len(isl)] + [dm(v) for i in isl for v in i] + [dm(v) for q in ring for v in q])
forec_(6636, 6072, 0, 500, [(6631, 6070.5, 6638.5, 6079.5), (6638.5, 6064, 6643.5, 6072)], [(6633.9, 6088.9), (6627.2, 6081.8), (6620.1, 6070.9), (6640, 6058.3), (6646.9, 6069.2), (6640.7, 6073.2), (6645.8, 6081.5)])
forec_(-1120.5, -2505.2, 1, 480, [(-1125.5, -2504.5, -1116.5, -2511.6), (-1121, -2499, -1112.3, -2505.9)], [(-1109.8, -2504.3), (-1122.3, -2494.5), (-1131.3, -2506.1), (-1118.8, -2515.9)])   # outline from OpenStreetMap; the photographs show it close to the road
forec_(2896, 4206, 2, 560, [(2893.2, 4203.0, 2892.1, 4207.4), (2900.6, 4205.2, 2899.5, 4209.6)], [(2888.3, 4200), (2905.9, 4205), (2904.9, 4213), (2886.6, 4207.8)])      # Manor Circus: the laser of 2022 and the aerial photograph show the canopy, Commons 105106096 its colours
forec_(3025, 4164, 3, 510, [(3017.6, 4155.5, 3015.7, 4168.5), (3025.6, 4156.7, 3023.7, 4169.7), (3034.2, 4161.6, 3032.9, 4170.8)], [(3013.5, 4150.2), (3031.3, 4152.9), (3031, 4154.5), (3032, 4154.6), (3031.7, 4156.6), (3041.6, 4158.2), (3039.1, 4174), (3038.1, 4173.8), (3037.9, 4174.8), (3033, 4174), (3032.8, 4175), (3027.9, 4174.2), (3027.4, 4177.2), (3012.6, 4174.8), (3012.8, 4173.9), (3011.8, 4173.7), (3011.9, 4172.7), (3010.9, 4172.6), (3011.6, 4168.6), (3010.6, 4168.4)])      # Manor Circus, south side: outline from the map, height from the laser; the pumps are a guess; its price sign from Mapillary 689160957436160
for o in bodies:
    c = o.q.centroid if o.bid is None else o.q.centroid; cx, cy = [int(v) for v in o.key.split('_')]; X, Y = cx * 250, cy * 250
    o.seed = zlib.crc32(('%.1f %.1f' % (mid0(o).x, mid0(o).y)).encode()) & 0xffff
    prep(o); f = o.front; gz = [height(x, y) for x, y in o.ring]; z0 = height(*f.m) if f is not None else sum(gz) / len(gz)
    if f is not None and f.kerb < 6: z0 += .12
    if o.upper or o.rear or f is None: z0 = base0.get(o.bid, z0)
    zlo = min(gz) - z0 - .5
    if id(o) in gone:
        name, o0 = gone[id(o)]
        if name == 'terrace' and f is not None and f.code >= 3: fronts.append([dm(f.a[0]), dm(f.a[1]), dm(f.b[0]), dm(f.b[1]), min(255, dm(f.kerb)), o.style, 0, dm(o.eaves), getattr(o, 'ov', {}).get('front', {}).get('boundary', '')])   # its gardens still need walls
        if o is not o0: continue
        cells[o.key].append([o.style, o.wall, o.roof, o.seed, int(z0 * 100), dm(min(gz) - z0 - .5), dm(o.base), dm(o.eaves), 1, 0, [v for x, y in o.ring for v in (dm(x - X), dm(y - Y))], [], [], [], name, 0, [X, Y]]); continue
    W = []; fw = None
    for e in o.E:
        if e is f and hasattr(o, 'ov'): o.ov['fi'] = len(W)
        if e.code == 0 or e.l < .04: continue
        if e is f: fw = len(W)
        if getattr(e, 'side', None): o.ov.setdefault('sides', {})[len(W)] = e.side
        prof = []
        if o.rp:
            ts = {0., 1.}
            for g in o.roofs:
                for x, y, z in g:
                    t = ((x - e.a[0]) * (e.b[0] - e.a[0]) + (y - e.a[1]) * (e.b[1] - e.a[1])) / (e.l * e.l)
                    if .02 < t < .98 and abs((x - e.m[0]) * e.n[0] + (y - e.m[1]) * e.n[1]) < .25: ts.add(round(t, 2))
            P_ = [(t, roofz(o, e.a[0] + (e.b[0] - e.a[0]) * t - e.n[0] * .02, e.a[1] + (e.b[1] - e.a[1]) * t - e.n[1] * .02)) for t in sorted(ts)]
            if any(abs(z - o.eaves) > .25 for t, z in P_): prof = [v for t, z in P_ for v in (round(t * 100), dm(max(z, o.eaves if o.kind != 'pieces' else min(o.eaves, z))))]
        W.append([dm(e.a[0] - X), dm(e.a[1] - Y), dm(e.b[0] - X), dm(e.b[1] - Y), e.code, dm(e.low if e.code == 1 and not getattr(e, 'part', False) else o.base), min(255, dm(e.kerb)) if e.code >= 3 else int(getattr(e, 'over', False))] + prof); stat[e.code] += 1
        if e.code >= 3 and e is f and not o.upper and o.style != SHED and getattr(o, 'front_of', None) is None: fronts.append([dm(e.a[0]), dm(e.a[1]), dm(e.b[0]), dm(e.b[1]), min(255, dm(e.kerb)), o.style, int(o.shop), dm(o.eaves), getattr(o, 'ov', {}).get('front', {}).get('boundary', '')])
    for h in o.holes:
        h = h if not Polygon(h).exterior.is_ccw else h[::-1]
        for i in range(len(h)): a, b = h[i], h[(i + 1) % len(h)]; W.append([dm(a[0] - X), dm(a[1] - Y), dm(b[0] - X), dm(b[1] - Y), 2, dm(o.base), 0])
    rg = o.rg if o.multi else ridges(o) if o.rp else []; ch = []
    if o.style in (VIC, EDW, THIRTIES, PARADE) and not o.upper and not o.rear and o.q.area > 34 and o.eaves > 4.4:
        lv = [] if getattr(o, 'rim', 0) else [(p, q) for p, q in rg if abs(p[2] - q[2]) < .3 and max(p[2], q[2]) > o.top - .5]
        if lv:
            p, q = max(lv, key=lambda s: math.dist(s[0][:2], s[1][:2])); l = math.dist(p[:2], q[:2]); d = ((q[0] - p[0]) / l, (q[1] - p[1]) / l)
            if d[0] * .8 + d[1] < 0: p, q, d = q, p, (-d[0], -d[1])
            jp, jq = (sum(LineString([e.a, e.b]).buffer(1.2).contains(Point(v[:2])) for e in o.E if e.code in (0, 1) and e.l > 3) for v in (p, q))   # a stack stands on the party wall
            if jq and not jp: p, q, d = q, p, (-d[0], -d[1])
            ends = [(p, d)] + ([(q, (-d[0], -d[1]))] if o.nb == 0 or l > 9 or not (jp and jq) and l > 4.5 and o.style != PARADE else [])
            for e_, u in ends:
                k = .35 if l > 2 else 0; c_ = (e_[0] + u[0] * k, e_[1] + u[1] * k)
                if o.rp and not o.multi and (o.q.distance(Point(c_)) > .1 or roofz(o, *c_) < e_[2] - 1): stat['chimney without a roof'] += 1; continue      # an L-shaped roof has its ridge elsewhere
                ch.append([dm(e_[0] + u[0] * k - X), dm(e_[1] + u[1] * k - Y), dm(e_[2]), round(math.degrees(math.atan2(u[0], -u[1]))) % 180, 2 + o.seed % 5 if o.style != THIRTIES else 1 + o.seed % 3])
        elif f is not None and (o.nb or getattr(o, 'rim', 0)): # flat or butterfly: stack on the party wall
            pw = [e for e in o.E if e.code < (3 if getattr(o, 'rim', 0) else 2) and e.l > 4]
            if pw: e = pw[0]; ch.append([dm(e.m[0] - e.n[0] * .3 - X), dm(e.m[1] - e.n[1] * .3 - Y), dm((o.top if getattr(o, 'rim', 0) else o.eaves) + .3), round(math.degrees(math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]))) % 180, 3 + o.seed % 4])
    for c_ in list(ch):                                      # a stack over a slope or a lower part reaches down to the roof (6th value: dm further down); none where there is no roof at all
        if not o.roofs: break
        h_ = None
        for g in o.roofs:
            if len(g) < 3 or not Polygon([(v[0], v[1]) for v in g]).buffer(.6).contains(Point(c_[0] / 10 + X, c_[1] / 10 + Y)): continue
            A = np.array([[v[0] - X, v[1] - Y, 1] for v in g]); q_ = np.linalg.lstsq(A, np.array([v[2] for v in g]), rcond=None)[0]; h1 = float(q_ @ [c_[0] / 10, c_[1] / 10, 1]); h_ = h1 if h_ is None else max(h_, h1)
        if h_ is None: ch.remove(c_); stat['chimney without a roof'] += 1
        elif c_[2] / 10 - 1.25 > h_ - .2: c_.append(dm(c_[2] / 10 - 1.25 - h_ + .5)); stat['chimney made longer'] += 1
    if getattr(o, 'ov', {}).get('stackAt'): ch = [[dm(x_ - X), dm(y_ - Y), dm(z_), a_, n_, 30] for x_, y_, z_, a_, n_ in o.ov['stackAt']]; o.ov = {**{k_: v_ for k_, v_ in o.ov.items() if k_ != 'stackAt'}, 'chimneys': len(ch)}; stat['stacks placed from a photo'] += len(ch)
    if o.shop and o.front is not None and -625 < o.q.centroid.x < 300 and -482 < o.q.centroid.y < -250 and 'fd' not in getattr(o, 'ov', {}): o.ov = {**getattr(o, 'ov', {}), 'fd': FD[int(o.q.centroid.x * 7 + o.q.centroid.y * 3) % len(FD)]}; stat['deep fascia'] += 1
    if o.roof == CLAY and tilecol(o) and 'roofColour' not in getattr(o, 'ov', {}): o.ov = {**getattr(o, 'ov', {}), 'roofColour': tilecol(o)}; stat['roof colour from the air'] += 1
    n = getattr(o, 'ov', {}).get('storeys') or (1 if o.eaves - o.base < 4.5 and not o.shop else 0) or max(1, round(o.eaves - o.base) and round((o.eaves - o.base) / {VIC: 3.0, EDW: 2.9, THIRTIES: 2.65, POSTWAR: 2.75, PARADE: 3.15, MODERN: 2.9, SHED: 2.8}.get(o.style, 2.9)))
    fl = (1 if o.shop else 0) | (2 if o.nb == 1 else 0) | (4 if o.nb >= 1 else 0) | (0 if o.rp or o.multi else 8) | (64 if o.multi else 0) | (16 if o.upper else 0) | (32 if o.rear else 0)
    flatring = [] if o.rp or o.multi else [[v for x, y in o.ring for v in (dm(x - X), dm(y - Y), dm(o.eaves))]]
    pl = plot(o, f, z0) if fw is not None else 0
    if pl and paved(f, pl[0] / 10): o.ov = {**getattr(o, 'ov', {}), 'front': {**getattr(o, 'ov', {}).get('front', {}), 'drive': False, 'path': False}}; stat['front already paved'] += 1
    elif pl:
        en = reach(f, pl[0] / 10); stat['front reaches the paving' if en is None else 'path end moved' if max(en) > 0 else 'no paving in front'] += 1
        if en: o.ov = {**getattr(o, 'ov', {}), 'front': {**getattr(o, 'ov', {}).get('front', {}), 'end': en}}
    if pl:                                                   # gardens cut short by a parking strip (tools/survey/plot_depths.json)
        for q_, d_ in PLOTS:
            if o.q.contains(q_):
                pl = [min(pl[0], d_), *pl[1:]]; fr_ = getattr(o, 'ov', {}).get('front', {}); stat['garden cut short'] += 1
                if fr_.get('end'): o.ov = {**o.ov, 'front': {**fr_, 'end': [min(v, d_) for v in fr_['end']]}}
    if pl:                                                   # on a slope: the ground at the four corners of the plot too
        c4 = [int(round((height(q[0] + f.n[0] * e, q[1] + f.n[1] * e) + r - z0) * 100)) for e, r in ((.3, 0), (pl[0] / 10, .1)) for q in (f.a, f.b)]
        if max(abs(c4[0] - c4[1]), abs(c4[2] - c4[3])) > 15 or max(map(abs, c4[:2])) > 25: pl = pl[:4] + c4; stat['plot on a slope'] += 1
    if pl or fw is not None and nameof(o) in ON:             # the garden is measured from this wall: say so when the mesher would guess another one
        g_ = max((w for w in W if w[4] >= 3), key=lambda w: math.hypot(w[2] - w[0], w[3] - w[1]) / 10 - w[6] * .02 + (2 if w[4] == 4 else 0), default=None)
        if g_ is not W[fw]: o.ov = {**getattr(o, 'ov', {}), 'fi': fw}; stat['front told'] += 1
    cells[o.key].append([o.style, o.wall, o.roof, o.seed, int(round(z0 * 100)), dm(min(gz) - z0 - .5 - (getattr(o, 'ov', 0) or {}).get('deep', 0)), dm(o.base), dm(o.eaves), n, fl, W, [[v for x, y, z in g for v in (dm(x - X), dm(y - Y), dm(z))] for g in o.roofs] or flatring, [[dm(p[0] - X), dm(p[1] - Y), dm(p[2]), dm(q[0] - X), dm(q[1] - Y), dm(q[2])] for p, q in rg], ch, o.gseed & 0xffff, getattr(o, 'sn', 0), getattr(o, 'ov', 0), pl] + ([[[dm(x - X), dm(y - Y)] for x, y in o.ring]] if o.multi else []))
    if f is not None and o.q.area > 24: roster.append((o, z0))
for f_ in os.listdir(OUT):
    if not QUICK and f_.endswith('.json.gz'): os.unlink(os.path.join(OUT, f_))
tot = 0; mx = (0, '')
def save(name, obj):
    global tot, mx
    b = gzip.compress(json.dumps(obj, separators=(',', ':')).encode(), 9, mtime=0); open(os.path.join(OUT, name + '.json.gz'), 'wb').write(b); tot += len(b); mx = max(mx, (len(b), name))
for k, v in cells.items():
    if not QUICK or k in KEEP: save(k, {'b': v})
if not QUICK: json.dump(sorted(cells), open(os.path.join(OUT, 'index.json'), 'w'), separators=(',', ':'))
print('cells', len(cells), 'KB', tot // 1024, 'largest', mx, 'walls', dict(stat))
if os.environ.get('FRONTDBG'): json.dump([[nameof(o), getattr(o, 'addr', ''), getattr(o, 'home', None), o.front.street, o.front.yard, sorted(getattr(o, 'ov', {})), [[round(e.l, 1), e.code, e.street, e.yard] for e in o.E if e.code >= 3]] for o in bodies if getattr(o, 'front', None) is not None], open(os.environ['FRONTDBG'], 'w'))
if not QUICK: save('fronts', dict(units='dm', cols=['x0', 'y0', 'x1', 'y1', 'to_kerb', 'style', 'shop', 'eaves', 'boundary'], fronts=fronts))

if LIST:                                                     # every building on the R68 between Teddington and Twickenham, in driving order
    g = LineString([(a / 10, b / 10) for a, b in zip(*[iter(rd('game/data/drives.json.gz')['R68-in']['line'])] * 2)]); out = []; N = {v: k for k, v in STYLES.items()}; M = {v: k for k, v in WALLS.items()}
    for o, z0 in roster:
        c = o.q.centroid; s_ = g.project(c); q = g.interpolate(s_); d = c.distance(q)
        if d > 60 or o.front.code != 4 or not 5000 < s_ < 8900: continue
        t = g.interpolate(s_ + 1); side = 'left' if (t.x - q.x) * (c.y - q.y) - (t.y - q.y) * (c.x - q.x) > 0 else 'right'
        out.append(dict(id=bido(o), s=round(s_), side=side, street=o.front.street, at=[round(c.x, 1), round(c.y, 1)], frontage=round(o.front.l, 1), setback=round(o.front.kerb, 1), style=N[o.style], wall=M.get(o.wall), eaves=round(o.eaves, 1), roof=o.kind, shop=o.shop, joined=o.nb, area=round(o.q.area)))
    out.sort(key=lambda r: r['s']); open(os.path.join(ROOT, 'tools/buildings_r68.json'), 'w').write('[\n' + ',\n'.join(json.dumps(r) for r in out) + '\n]\n'); print('listed', len(out))
print('landmarks still guessed:', ', '.join(GUESSED), '| houses still guessed:', sum(str(d.get('note', '')).startswith('GUESS') for d in json.load(open(os.path.join(ROOT, 'tools/buildings_detail.json')))))

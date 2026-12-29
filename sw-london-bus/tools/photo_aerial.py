#!/usr/bin/env python3
"""Aerial photographs and laser heights along the R68, turned into survey tables.

Source, all Open Government Licence v3 (Environment Agency), fetched from
https://environment.data.gov.uk/survey (tile search: POST the area as GeoJSON to
https://environment.data.gov.uk/tiles/collections/survey/search, then GET each result's uri):
  vertical_aerial_photography_tiles_rgb / 2008 / 0.4   40 cm orthophotos, flown 25 Aug 2007 to 18 Oct 2008
  lidar_composite_dtm, _first_return_dsm, _last_return_dsm / 2022 / 1   1 m heights
  lidar_tiles_dsm / 2012 / 0.5   50 cm heights
The photographs are ECW files. Decode each 2 km sheet to raw RGB named <easting>_<northing of top>.rgb,
5000 x 5000 pixels, with any ECW reader (libecwj2 3.3 was used).

Usage, needs numpy scipy pillow shapely rasterio pyproj and the OSTN15 grid in pyproj's data folder:
  photo_aerial.py cells   WORK   photo and height cells in the world frame (WORK/x tifs, WORK/rgb sheets)
  photo_aerial.py align   WORK   measure photo against roads and heights against footprints
  photo_aerial.py survey  WORK   data/survey/roofs.json.gz and trees.json.gz
  photo_aerial.py look    WORK x y size out.png   overlay for checking
WORK/cells/<cx_cy>.jpg is 0.2 m a pixel, north up; WORK/cells/<cx_cy>_<layer>.png is 0.5 m a pixel,
16 bit, value = centimetres above ground + 1000, 0 = no data.
"""
import glob, gzip, json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..', 'data')
CELL, PR, HR = 250, .2, .5
REACH = 120
Image.MAX_IMAGE_PIXELS = None


def jz(name):
    with gzip.open(os.path.join(DATA, name)) as f:
        return json.load(f)


def origin():
    with open(os.path.join(DATA, 'terrain.json')) as f:
        return json.load(f)['origin']


def route():
    from shapely.geometry import LineString
    r = next(r for r in jz('routes.json.gz') if r['route'] == 'R68' and r['dir'] == 'in')
    return LineString(np.array(r['line']).reshape(-1, 2) / 10)


def cell_keys(line, reach=REACH):
    from shapely.geometry import box
    b = line.buffer(reach)
    x0, y0, x1, y1 = (int(v // CELL) for v in b.bounds)
    return [(i, j) for i in range(x0, x1 + 1) for j in range(y0, y1 + 1)
            if b.intersects(box(i * CELL, j * CELL, (i + 1) * CELL, (j + 1) * CELL))]


# ---------------------------------------------------------------- cells
def to_bng():
    import pyproj
    from pyproj.transformer import TransformerGroup
    g = TransformerGroup(4326, 27700, always_xy=True)
    if g.unavailable_operations and not g.best_available:
        sys.exit('install the OSTN15 grid: pyproj sync --file uk_os_OSTN15_NTv2_OSGBtoETRS.tif')
    t, o = g.transformers[0], origin()
    return lambda x, y: t.transform(o['lon'] + np.asarray(x, float) / o['mPerDegLon'],
                                    o['lat'] + np.asarray(y, float) / o['mPerDegLat'])


def cell_grid(bng, cx, cy, res, dx=0, dy=0):
    """National Grid position of every pixel centre; the map is bilinear over a cell to under 1 mm."""
    n = round(CELL / res)
    X, Y = cx * CELL - dx, cy * CELL - dy
    e, m = bng([X, X + CELL, X, X + CELL], [Y + CELL, Y + CELL, Y, Y])
    u = (np.arange(n) + .5) / n
    v, u = np.meshgrid(u, u, indexing='ij')
    f = lambda q: (q[0] * (1 - u) + q[1] * u) * (1 - v) + (q[2] * (1 - u) + q[3] * u) * v
    return f(e), f(m)


class Sheets:
    def __init__(s, work):
        s.a = {}
        for f in glob.glob(os.path.join(work, 'rgb', '*.rgb')):
            e, n = map(int, os.path.basename(f)[:-4].split('_'))
            s.a[e, n] = np.memmap(f, 'u1', 'r', shape=(5000, 5000, 3))

    def block(s, e0, n1, w, h):
        """Pixels from the 0.4 m lattice: column e0, row n1 counted in pixels from the grid origin."""
        out = np.zeros((h, w, 3), 'u1')
        for (E, N), a in s.a.items():
            c0, r0 = round(E / .4), round(-N / .4)
            x0, x1 = max(e0, c0), min(e0 + w, c0 + 5000)
            y0, y1 = max(n1, r0), min(n1 + h, r0 + 5000)
            if x0 < x1 and y0 < y1:
                out[y0 - n1:y1 - n1, x0 - e0:x1 - e0] = a[y0 - r0:y1 - r0, x0 - c0:x1 - c0]
        return out

    def sample(s, e, n):
        # sheets start 0.2 m west and north of the 2 km line, so pixel centres sit on multiples of 0.4 m
        c, r = e / .4, -n / .4
        c0, r0 = int(c.min()) - 3, int(r.min()) - 3
        b = s.block(c0, r0, int(c.max()) + 4 - c0, int(r.max()) + 4 - r0).astype('f4')
        return np.stack([ndi.map_coordinates(b[..., k], [r - r0, c - c0], order=3, mode='nearest')
                         for k in range(3)], -1)


def colour(rgb):
    """The film has a blue haze. Black point per band from shadows, gain from sunlit asphalt."""
    lo, hi = np.array([22, 40, 52.]), np.array([247, 250, 252.])
    v = np.clip((rgb - lo) / (hi - lo), 0, 1)
    v = v ** .9 * np.array([1.035, 1.01, .955])       # sunlit asphalt comes out neutral
    l = v.mean(-1, keepdims=True)
    return np.clip(l + (v - l) * 1.5, 0, 1) * 255     # colour lost to haze, by eye against red tile and grass


class Tifs:
    def __init__(s, work, product):
        import rasterio
        s.r = [rasterio.open(f) for f in sorted(glob.glob(os.path.join(work, 'x', product + '-*', '*.tif')))]

    def sample(s, e, n):
        from rasterio.windows import from_bounds
        out = np.full(e.shape, np.nan, 'f4')
        for r in s.r:
            b, q = r.bounds, r.res[0]
            if e.max() < b.left or e.min() > b.right or n.max() < b.bottom or n.min() > b.top:
                continue
            c, w = (e - b.left) / q - .5, (b.top - n) / q - .5
            c0, r0 = max(0, int(c.min()) - 2), max(0, int(w.min()) - 2)
            c1, r1 = min(r.width, int(c.max()) + 3), min(r.height, int(w.max()) + 3)
            if c1 <= c0 or r1 <= r0:
                continue
            a = r.read(1, window=((r0, r1), (c0, c1))).astype('f4')
            a[a < -50] = np.nan
            # one pixel of overlap, so neighbouring sheets meet without a gap
            a, c0, r0 = np.pad(a, 1, mode='edge'), c0 - 1, r0 - 1
            v = ndi.map_coordinates(a, [w - r0, c - c0], order=1, mode='constant', cval=np.nan)
            near = ndi.map_coordinates(a, [w - r0, c - c0], order=0, mode='constant', cval=np.nan)
            far = (c < -1) | (w < -1) | (c > r.width) | (w > r.height)
            v[far], near[far] = np.nan, np.nan
            v = np.where(np.isnan(v), near, v)
            out = np.where(np.isnan(out), v, out)
        return out


def do_cells(work):
    out = os.path.join(work, 'cells')
    os.makedirs(out, exist_ok=True)
    bng, line = to_bng(), route()
    sh = Sheets(work)
    off = shifts(work)
    dtm = Tifs(work, 'lidar_composite_dtm-2022-1')
    src = {'first': Tifs(work, 'lidar_composite_first_return_dsm-2022-1'),
           'last': Tifs(work, 'lidar_composite_last_return_dsm-2022-1'),
           'h12': Tifs(work, 'lidar_tiles_dsm-2012-0.5')}
    keys = cell_keys(line)
    index = {}
    for i, (cx, cy) in enumerate(keys):
        k = f'{cx}_{cy}'
        rgb = sh.sample(*cell_grid(bng, cx, cy, PR, *off['photo']))
        Image.fromarray(colour(rgb).astype('u1')).save(f'{out}/{k}.jpg', quality=92, subsampling=0)
        e, n = cell_grid(bng, cx, cy, HR, *off['height'])
        g = dtm.sample(e, n)
        layers = {}
        for name, t in src.items():
            h = t.sample(e, n) - g
            v = np.where(np.isnan(h), 0, np.clip(np.round(h * 100) + 1000, 1, 65535)).astype('u2')
            Image.fromarray(v).save(f'{out}/{k}_{name}.png')
            layers[name] = round(float((v > 0).mean()), 3)
        from shapely.geometry import Point
        index[k] = {'s': round(line.project(Point((cx + .5) * CELL, (cy + .5) * CELL))), 'photo':
                    round(float((rgb.max(-1) > 12).mean()), 3), **layers}
        if i % 20 == 0:
            print(k, index[k], flush=True)
    json.dump({'cell': CELL, 'photo': {'m_per_px': PR, 'native_m_per_px': .4, 'date': '2007-08-25 to 2008-10-18'},
               'height': {'m_per_px': HR, 'value': 'cm above ground + 1000, 0 = none',
                          'first': '2022 composite, first return, 1 m', 'last': '2022 composite, last return, 1 m',
                          'h12': 'April 2012 survey, 0.5 m'},
               'shift_applied_m': off, 'cells': index,
               'licence': 'Open Government Licence v3.0',
               'credit': '© Environment Agency copyright and/or database right 2008, 2012, 2022'},
              open(f'{out}/index.json', 'w'), indent=1)
    print(len(keys), 'cells')


def shifts(work):
    f = os.path.join(work, 'shift.json')
    if os.path.exists(f):
        return json.load(open(f))['apply']
    return {'photo': [0, 0], 'height': [0, 0]}


# ---------------------------------------------------------------- reading cells back
class Cells:
    def __init__(s, work):
        s.d, s.c = os.path.join(work, 'cells'), {}

    def get(s, cx, cy, layer):
        k = cx, cy, layer
        if k not in s.c:
            if len(s.c) > 60:
                s.c.pop(next(iter(s.c)))
            f = f'{s.d}/{cx}_{cy}' + ('.jpg' if layer == 'photo' else f'_{layer}.png')
            s.c[k] = np.asarray(Image.open(f)) if os.path.exists(f) else None
        return s.c[k]

    def crop(s, x0, y0, x1, y1, layer):
        """Array north up and the world position of its top left corner, snapped outward to whole pixels."""
        r = PR if layer == 'photo' else HR
        n = round(CELL / r)
        c0, c1 = math.floor(x0 / r), math.ceil(x1 / r)
        r0, r1 = math.floor(y0 / r), math.ceil(y1 / r)
        a = np.zeros((r1 - r0, c1 - c0) + ((3,) if layer == 'photo' else ()), 'f4')
        for cx in range(c0 // n, (c1 - 1) // n + 1):
            for cy in range(r0 // n, (r1 - 1) // n + 1):
                q = s.get(cx, cy, layer)
                if q is None:
                    continue
                xa, xb = max(c0, cx * n), min(c1, cx * n + n)
                ya, yb = max(r0, cy * n), min(r1, cy * n + n)
                a[r1 - yb:r1 - ya, xa - c0:xb - c0] = q[cy * n + n - yb:cy * n + n - ya, xa - cx * n:xb - cx * n]
        if layer != 'photo':
            a = np.where(a == 0, np.nan, (a - 1000) / 100)
        return a, c0 * r, r1 * r


def raster(rings, x0, y1, res, shape):
    """Mask of a polygon (outer ring, then holes) in pixels."""
    im = Image.new('1', shape[::-1])
    d = ImageDraw.Draw(im)
    for i, g in enumerate(rings):
        d.polygon([((x - x0) / res - .5, (y1 - y) / res - .5) for x, y in g], fill=0 if i else 1)
    return np.asarray(im)


def rings_of(flat):
    return [np.array(g, float).reshape(-1, 2) / 10 for g in flat]


# ---------------------------------------------------------------- alignment
def buildings(line, reach=REACH):
    """[(cell key, index, parts, union polygon)] whose footprint comes within reach of the route."""
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    d, out = jz('buildings.json.gz'), []
    for k, bs in d['cells'].items():
        for i, parts in enumerate(bs):
            ps = [Polygon(r[0], r[1:]).buffer(0) for r in (rings_of(p[9:]) for p in parts)]
            u = unary_union(ps)
            if not u.is_empty and line.distance(u) < reach:
                out.append((k, i, parts, u))
    return d, out


def polys(g):
    return [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon' and q.area > 0]


def draw(geoms, x0, y1, res, shape):
    m = np.zeros(shape, bool)
    for g in geoms:
        for q in polys(g):
            m |= raster([np.array(q.exterior.coords)] + [np.array(h.coords) for h in q.interiors], x0, y1, res, shape)
    return m


def best_shift(inside, sig, valid, res, reach=5., band=3.):
    """Shift (dx east, dy north, metres) to add to sig so that it best fits the shape `inside`:
    the largest contrast between the shape and a band round it, counting only valid pixels of sig."""
    rim = (ndi.distance_transform_edt(~inside) * res < band) & ~inside
    n = round(reach / res)
    fs, fv = (np.conj(np.fft.rfft2(q.astype('f4'))) for q in (sig * valid, valid))
    def corr(m, f):
        c = np.fft.irfft2(np.fft.rfft2(m.astype('f4')) * f, s=sig.shape)
        return np.roll(c, (n, n), (0, 1))[:2 * n + 1, :2 * n + 1]
    vi, vo = corr(inside, fv), corr(rim, fv)
    if min(vi.min(), vo.min()) < 400:
        return None
    c = corr(inside, fs) / vi - corr(rim, fs) / vo
    i, j = np.unravel_index(c.argmax(), c.shape)
    if not (0 < i < 2 * n and 0 < j < 2 * n):
        return None
    f = lambda a, b, d: .5 * (a - d) / (a - 2 * b + d)
    di, dj = f(c[i - 1, j], c[i, j], c[i + 1, j]), f(c[i, j - 1], c[i, j], c[i, j + 1])
    return (j - n + dj) * res, -(i - n + di) * res, float((c[i, j] - np.median(c)) / (c.std() + 1e-9))


def do_align(work):
    from shapely.geometry import Polygon, box
    from shapely.strtree import STRtree
    line, C = route(), Cells(work)
    road = [Polygon(r[0], r[1:]).buffer(0) for g, _, *r in ([p[0], p[1]] + rings_of(p[2:]) for p in
            jz('surface.json.gz')['polys']) if g == 0]
    bld = [b[3] for b in buildings(line, 200)[1]]
    rt, bt = STRtree(road), STRtree(bld)
    rows = []
    for cx, cy in cell_keys(line):
        x0, y0 = cx * CELL, cy * CELL
        b = box(x0, y0, x0 + CELL, y0 + CELL)
        rs, bs = [road[i] for i in rt.query(b)], [bld[i] for i in bt.query(b)]
        row = {'cell': f'{cx}_{cy}', 's': round(line.project(b.centroid))}
        ph = C.get(cx, cy, 'photo')
        h = C.get(cx, cy, 'first')
        H = np.nan_to_num((h.astype('f4') - 1000) / 100)
        rm4, bm5 = draw(rs, x0, y0 + CELL, .4, (625, 625)), draw(bs, x0, y0 + CELL, .5, (500, 500))
        if ph.max() > 0 and rm4.mean() > .03:
            p = np.asarray(Image.fromarray(ph).resize((625, 625), Image.BOX)).astype('f4')
            tall = np.asarray(Image.fromarray(np.clip(H, 0, 9)).resize((625, 625)))
            sat, lum = p.max(-1) - p.min(-1), p.mean(-1)
            like = np.exp(-(sat / 28) ** 2) * np.exp(-((lum - 125) / 55) ** 2) * (tall < 1.5)
            # shade hides one side of a street and would drag the answer sideways: leave it out
            lit = ~ndi.binary_dilation(lum < 78, iterations=2)
            row['photo_road'] = best_shift(rm4, ndi.gaussian_filter(like, 1), lit, .4)
        if bm5.mean() > .03:
            row['height_building'] = best_shift(bm5, np.clip(H, 0, 4.) / 4, np.ones_like(bm5), .5)
            if ph.max() > 0:       # roof edges in the photo: includes the lean of tall things
                p = np.asarray(Image.fromarray(ph).resize((500, 500), Image.BOX)).astype('f4').mean(-1)
                g = np.minimum(ndi.gaussian_gradient_magnitude(p, 1), 40)
                e = bm5 ^ ndi.binary_erosion(bm5)
                row['photo_roof'] = best_shift(e, ndi.gaussian_filter(g, .7), np.ones_like(bm5), .5, band=2)
        rows.append(row)
    rep = {}
    for k in ('photo_road', 'height_building', 'photo_roof'):
        v = np.array([r[k] for r in rows if r.get(k)])
        med = np.median(v[:, :2], 0)
        rep[k] = {'median_dx_dy': np.round(med, 2).tolist(), 'cells': len(v),
                  'spread_mad': np.round(np.median(abs(v[:, :2] - med), 0), 2).tolist(),
                  'within_1m': round(float((np.hypot(*(v[:, :2] - med).T) < 1).mean()), 2)}
    f = os.path.join(work, 'shift.json')
    old = json.load(open(os.path.join(work, 'cells', 'index.json')))['shift_applied_m']     # what the cells carry now
    # Two controls for the photo: roads (dragged by parked cars and shade) and roofs (dragged by lean). Take the middle.
    left = {'photo': np.mean([rep['photo_road']['median_dx_dy'], rep['photo_roof']['median_dx_dy']], 0),
            'height': np.array(rep['height_building']['median_dx_dy'])}
    new = {k: np.round(np.add(old[k], v), 2).tolist() if np.hypot(*v) > .35 else old[k] for k, v in left.items()}
    hist = json.load(open(f))['runs'] if os.path.exists(f) else []
    json.dump({'apply': new, 'runs': hist + [{'with': old, 'left': rep}], 'cells': rows}, open(f, 'w'), indent=1)
    print(json.dumps(rep, indent=1), 'apply', new)


# ---------------------------------------------------------------- roofs
RING = (lambda d: (d <= 4.6) & (d >= 2.4))(np.hypot(*np.mgrid[-4:5, -4:5]))


def planes(P, h, rng, tol=.22, most=8):
    """Peel planes off a roof. P: points (m), h: heights. Returns [(ax, ay, c, member mask)], biggest first."""
    left, out = np.ones(len(h), bool), []
    A = np.c_[P, np.ones(len(h))]
    need = max(9, .05 * len(h))
    while left.sum() >= need and len(out) < most:
        idx = np.flatnonzero(left)
        # each trial: a random point and two neighbours 1 to 4 m away
        i = rng.choice(idx, 60)
        near = np.linalg.norm(P[idx][None] - P[i][:, None], axis=2)
        w = np.where((near > .8) & (near < 4), rng.random(near.shape), 0)
        j, k = np.argsort(-w, 1)[:, :2].T
        T = np.stack([A[i], A[idx[j]], A[idx[k]]], 1)
        ok = abs(np.linalg.det(T)) > 1
        if not ok.any():
            break
        co = np.linalg.solve(T[ok], np.stack([h[i], h[idx[j]], h[idx[k]]], 1)[ok][..., None])[..., 0]
        co = co[np.hypot(co[:, 0], co[:, 1]) < 2.2]
        if not len(co):
            break
        n = (abs(A[idx] @ co.T - h[idx][:, None]) < tol).sum(0)
        c = co[n.argmax()]
        for _ in range(3):
            m = left & (abs(A @ c - h) < tol * 1.2)
            if m.sum() < 6:
                break
            c = np.linalg.lstsq(A[m], h[m], rcond=None)[0]
        m = left & (abs(A @ c - h) < tol * 1.3)
        if m.sum() < need:
            break
        out.append((c[0], c[1], c[2], m))
        left &= ~m
    return out


def angdiff(a, b):
    return abs((a - b + math.pi) % (2 * math.pi) - math.pi)


def repeats(P, a, opp):
    """True when slopes alternate across the ridge direction (M roof, saw tooth), not along a bent terrace."""
    if min(len(a['p']), len(opp['p'])) < 2 and max(len(a['p']), len(opp['p'])) < 2:
        return False
    d = np.array([math.cos(a['d']), math.sin(a['d'])])
    n = np.array([-d[1], d[0]])
    for g in (a, opp):
        c = np.array([P[p[3]].mean(0) for p in g['p']])
        if len(c) > 1 and np.ptp(c @ d) > max(3, 1.5 * np.ptp(c @ n)):
            return True
    return False


def roof_form(P, h, pl, axis):
    """Form of the main roof out of its planes. axis: long direction of the footprint, radians."""
    n = len(h)
    tilt = [math.hypot(p[0], p[1]) for p in pl]
    size = [p[3].sum() / n for p in pl]
    flat = sum(q for q, t in zip(size, tilt) if t < .14)
    pit = [(q, t, math.atan2(-p[1], -p[0]), p) for q, t, p in zip(size, tilt, pl) if t >= .2]   # downhill bearing
    pitched, known = sum(q[0] for q in pit), sum(size)
    if known < .35:
        return dict(form='unclear', known=known)
    if pitched < .2 or flat > 3 * pitched:
        return dict(form='flat', known=known, share=flat)
    # group downhill bearings within 30 degrees
    grp = []
    for q, t, d, p in sorted(pit, key=lambda q: -q[0]):
        for g in grp:
            if angdiff(g['d'], d) < .55:
                z = g['q'] + q
                g['t'] = (g['t'] * g['q'] + t * q) / z
                g['q'], g['p'] = z, g['p'] + [p]
                break
        else:
            grp.append(dict(d=d, q=q, t=t, p=[p]))
    grp = [g for g in grp if g['q'] > .06]
    if not grp:
        return dict(form='unclear', known=known)
    a = grp[0]
    opp = next((g for g in grp[1:] if angdiff(g['d'], a['d'] + math.pi) < .5), None)
    side = [g for g in grp[1:] if abs(angdiff(g['d'], a['d']) - math.pi / 2) < .5]
    r = dict(known=known, share=pitched, pitch=math.degrees(math.atan(a['t'])))
    if opp:
        r['pitch'] = math.degrees(math.atan((a['t'] * a['q'] + opp['t'] * opp['q']) / (a['q'] + opp['q'])))
        ca, co = (np.mean([P[p[3]].mean(0) for p in g['p']], 0) for g in (a, opp))
        out = (ca - co) @ [math.cos(a['d']), math.sin(a['d'])]
        sq = sum(g['q'] for g in side)
        if out < -.4 and len(a['p']) == 1 and len(opp['p']) == 1:
            r['form'] = 'valley'
        elif sq < .3 * (a['q'] + opp['q']) and repeats(P, a, opp):
            r['form'] = 'multi_gable'
        elif len(side) == 2 and min(g['q'] for g in side) > .06:
            r['form'] = 'hipped'
        elif side and sq > .25 * (a['q'] + opp['q']):
            r['form'] = 'half_hip_or_cross'     # one hipped end, or a cross wing
        else:
            r['form'] = 'gabled'
        r['ridge_dir'] = (a['d'] + math.pi / 2) % math.pi
    elif side:
        r['form'] = 'hipped' if len(side) == 2 else 'half_hip_or_cross'
        r['ridge_dir'] = (a['d'] + math.pi / 2) % math.pi
    else:
        r['form'] = 'skillion'
        r['downhill'] = a['d'] % (2 * math.pi)
    if flat > .8 * pitched:
        r['form'] = 'part_flat'
    r['faces'] = [dict(downhill=round(g['d'], 2), pitch=round(math.degrees(math.atan(g['t']))), share=round(g['q'], 2))
                  for g in grp[:5]]
    return r


def cover(px):
    """Material guess from colour corrected pixels (n x 3). The brighter part of the roof is the lit side."""
    lum = px.mean(1)
    green = (2 * px[:, 1] - px[:, 0] - px[:, 2]) > 34
    veg = float((green & (px[:, 1] > px[:, 0] + 6)).mean())
    q = px[~green] if (~green).sum() > 12 else px
    l = q.mean(1)
    lit = q[l >= np.percentile(l, 45)]
    r, g, b = c = np.median(lit, 0)
    L, red, warm = c.mean(), r - g, r - b
    if L > 185:
        k = 'white'                             # membrane, white chippings, glass glare
    elif red > 12 and warm > 14:
        k = 'clay'                              # red or orange tile
    elif red > 5 and warm > 7 or warm > 22:
        k = 'brown'                             # concrete tile, weathered clay
    elif L > 150:
        k = 'light_grey'
    else:
        k = 'slate'                             # natural slate, lead, dark felt
    return [int(v) for v in c], k, veg


def rect(m, x0, y1, res):
    """Smallest rectangle round a mask: [cx, cy, length, width, angle] in world metres."""
    from shapely.geometry import MultiPoint
    r, c = np.nonzero(m)
    x, y = x0 + (c + .5) * res, y1 - (r + .5) * res
    q = MultiPoint(np.c_[x, y]).buffer(res / 2).minimum_rotated_rectangle
    p = np.array(q.exterior.coords)[:3]
    a, b = p[1] - p[0], p[2] - p[1]
    la, lb = np.hypot(*a), np.hypot(*b)
    if la < lb:
        a, la, lb = b, lb, la
    return [round(float(v), 1) for v in (*q.centroid.coords[0], la, lb)] + [round(math.atan2(a[1], a[0]) % math.pi, 2)]


class Local:
    """Footprints drift by up to 2 m from street to street. Where the houses round a spot really stand,
    from the heights: the shift to add to a footprint, found over a 90 m window every 40 m."""
    def __init__(s, C, tree, us):
        s.C, s.t, s.u, s.c = C, tree, us, {}

    def node(s, a, b):
        if (a, b) not in s.c:
            from shapely.geometry import box
            x, y = a * 40, b * 40
            q = x - 45, y - 45, x + 45, y + 45
            h, X, Y = s.C.crop(*q, 'first')
            m = draw([s.u[i] for i in s.t.query(box(*q))], X, Y, HR, h.shape)
            v = None
            if m.mean() > .06:
                v = best_shift(m, np.clip(np.nan_to_num(h), 0, 4) / 4, np.isfinite(h), HR, 3.5, 2.5)
            s.c[a, b] = (-v[0], -v[1]) if v and v[2] > 1.5 else None
        return s.c[a, b]

    def at(s, x, y):
        a, b = math.floor(x / 40), math.floor(y / 40)
        v = [s.node(i, j) for i in range(a - 1, a + 3) for j in range(b - 1, b + 3)
             if math.hypot(i * 40 - x, j * 40 - y) < 62]
        v = [q for q in v if q]
        return np.median(v, 0).tolist() if len(v) > 1 else [0, 0]


def survey_roof(b, C, lean, names, move=(0, 0)):
    from shapely.affinity import translate
    k, i, parts, u0 = b
    u = translate(u0, *move)
    x0, y0, x1, y1 = u.bounds
    box = x0 - 2, y0 - 2, x1 + 2, y1 + 2
    now, X, Y = C.crop(*box, 'first')
    last = C.crop(*box, 'last')[0]
    old = C.crop(*box, 'h12')[0]
    m = draw([u], X, Y, HR, now.shape)
    small = m.sum() < 60
    core = m if small else ndi.binary_erosion(m)
    out = dict(cell=k, i=i, at=[round(v, 1) for v in u0.representative_point().coords[0]], area=round(u.area, 1),
               data=dict(ridge=max(p[1] for p in parts) / 10))
    if math.hypot(*move) > .5:
        out['moved'] = [round(v, 1) for v in move]
    from shapely.geometry import Polygon
    size = [Polygon(rings_of(p[9:])[0]).area for p in parts]
    main = max((p for p, z in zip(parts, size) if z > .3 * max(size)), key=lambda p: p[1])
    out['data'].update(eaves=round((main[1] - main[3]) / 10, 1), main_top=main[1] / 10, form=names['roof'][main[2]],
                       cover=names['cover'][main[6]], angle=main[4])
    v = now[core]
    if m.sum() < 12 or np.isfinite(v).mean() < .8:
        return dict(out, conf=0, note='no height data' if m.sum() >= 12 else 'too small')
    med = float(np.nanmedian(v))
    v12 = old[core]
    have12 = np.isfinite(v12).mean() > .9
    change = float(np.nanmedian(v12) - med) if have12 else None
    low = float((now[m] < 1.5).mean())
    if med < 1.6:
        return dict(out, conf=.5, height=round(med, 1), note='nothing standing here in the laser survey')
    use12 = have12 and abs(change) < 1.2 and np.nanmean(abs(now[core] - old[core]) > 2) < .3
    H = (old if use12 else now).copy()
    # 1. small things standing proud of a high surrounding: chimneys, dormer cheeks, plant. Neighbours count as
    # surroundings, because stacks sit on party walls. Height above the 80th percentile of a 2 m ring.
    F = np.nan_to_num(H)
    base = ndi.percentile_filter(F, 80, footprint=RING)
    up = F - base
    solid = ndi.uniform_filter((F > np.maximum(2.5, F * 0 + .55 * np.nanpercentile(H[m], 90))).astype('f4'), 9) > .6
    peak = (ndi.maximum_filter(up, 5) == up) & (up > .55) & solid & ndi.binary_dilation(m)
    stacks = [[round(X + (c + .5) * HR, 1), round(Y - (r + .5) * HR, 1), round(float(F[r, c]), 1), round(float(up[r, c]), 1)]
              for r, c in zip(*np.nonzero(peak))]
    up = np.where(m, up, 0)
    # 2. planes. Points: roof pixels without blobs and without the footprint's ragged edge
    ok = core & np.isfinite(H) & (H > 1.6) & (up < .5)
    if ok.sum() < 9:
        return dict(out, conf=.1, height=round(med, 1), note='mostly low')
    r, c = np.nonzero(ok)
    big = len(r) > 2500
    if big:
        z = np.random.default_rng(1).choice(len(r), 2500, replace=False)
        r, c = r[z], c[z]
    P, h = np.c_[(c + .5) * HR, -(r + .5) * HR], H[r, c].astype('f8')
    # 3. split off lower blocks: a clear step in height, not a slope
    G = np.where(ok, H, 0)
    st = (ndi.maximum_filter(G, 3) - np.where(ndi.minimum_filter(np.where(ok, H, 99), 3) > 90, 0,
          ndi.minimum_filter(np.where(ok, H, 99), 3))) > (1.5 if use12 else 2.6)
    lab, n = ndi.label(ok & ~st)
    if n > 1:
        d, (ri, ci) = ndi.distance_transform_edt(lab == 0, return_indices=True)
        lab = np.where(ok, lab[ri, ci], 0)
    blocks = []
    for q in range(1, n + 1):
        z = lab == q
        if z.sum() * HR * HR >= 5:
            blocks.append((float(np.percentile(H[z], 90)), int(z.sum()), z))
    if not blocks:
        blocks = [(float(np.percentile(h, 90)), len(h), ok)]
    blocks.sort(key=lambda q: -q[1] * min(q[0], 12))
    bm = blocks[0][2]
    pick = bm[r, c]
    P1, h1 = P[pick], h[pick]
    if len(h1) < 9:
        P1, h1, bm = P, h, ok
    ring = u.minimum_rotated_rectangle
    e = np.diff(np.array(ring.exterior.coords)[:3], axis=0)
    e = e[np.hypot(*e.T).argmax()]
    pl = planes(P1, h1, np.random.default_rng(int(abs(x0 * 10)) + 7), .22 if use12 else .28)
    f = roof_form(P1, h1, pl, math.atan2(e[1], e[0]))
    ridge = float(np.percentile(h1, 97))
    if f['form'] in ('flat', 'unclear') or not pl:
        eaves = ridge = float(np.median(h1)) if f['form'] == 'flat' else ridge
        if f['form'] == 'unclear':
            eaves = float(np.percentile(h1, 8))
    else:       # low edge of the pitched planes, carried out to the wall line
        lo = [np.percentile(h1[p[3]], 6) - (0 if small else HR * math.hypot(p[0], p[1])) for p in pl
              if math.hypot(p[0], p[1]) >= .2 and p[3].sum() > .08 * len(h1)]
        eaves = float(np.median(lo)) if lo else float(np.percentile(h1, 6))
    out.update(ridge=round(ridge, 1), eaves=round(min(eaves, ridge), 1), form=f['form'])
    for q in ('pitch', 'ridge_dir', 'downhill'):
        if q in f:
            out[q] = round(f[q], 2 if q != 'pitch' else 0)
    if f.get('faces'):
        out['faces'] = f['faces']
    out['main'] = rect(bm, X, Y, HR)
    ext = [dict(rect=rect(z, X, Y, HR), top=round(t, 1), area=round(a * HR * HR, 1)) for t, a, z in blocks[1:6]]
    if ext:
        out['blocks'] = ext
    if stacks:
        out['chimneys'] = sorted(stacks, key=lambda q: -q[3])[:8]
    # 4. colour, from the photo moved by the local lean of the roofs
    ph, PX, PY = C.crop(*box, 'photo')
    g = bm if small else ndi.binary_erosion(bm)
    yy, xx = np.nonzero(g if g.sum() > 6 else bm)
    wx, wy = X + (xx + .5) * HR + lean[0], Y - (yy + .5) * HR + lean[1]
    pc = np.clip(((wx - PX) / PR).astype(int), 0, ph.shape[1] - 1)
    pr = np.clip(((PY - wy) / PR).astype(int), 0, ph.shape[0] - 1)
    px = np.concatenate([ph[np.clip(pr + a, 0, ph.shape[0] - 1), np.clip(pc + q, 0, ph.shape[1] - 1)] for a in (0, 1) for q in (0, 1)])
    veg = 0
    if (px.max(1) > 8).mean() > .9:
        out['colour'], out['cover'], veg = cover(px)
        if veg > .15:
            out['overhang'] = round(veg, 2)
    # trees over the roof: the first return stands well above the last
    canopy = float(np.nanmean((now - last)[core] > 1.5))
    fit = f['known']
    conf = min(1, .25 + .75 * fit) * (1 - .7 * canopy) * (1 if use12 else .8) * (1 - .6 * low)
    if m.sum() < 80:
        conf *= .7
    out['conf'] = round(max(.05, conf), 2)
    out['src'] = '2012' if use12 else '2022'
    if have12 and not use12:
        out['changed_since_2012'] = round(-change, 1)
    if low > .15:
        out['open_share'] = round(low, 2)
    # 5. against the data
    D = out['data']
    df = {}
    if abs(D['ridge'] - out['ridge']) > .8:
        df['ridge'] = round(out['ridge'] - D['ridge'], 1)
    if abs(D['eaves'] - out['eaves']) > .8:
        df['eaves'] = round(out['eaves'] - D['eaves'], 1)
    fam = lambda q: 'flat' if q in ('flat',) else 'pitched'
    if out['form'] != 'unclear' and fam(out['form']) != fam(D['form']):
        df['form'] = f"{D['form']}->{out['form']}"
    elif 'hip' in D['form'] and out['form'] == 'gabled' or D['form'] == 'gabled' and out['form'] == 'hipped':
        df['form'] = f"{D['form']}->{out['form']}"
    if 'cover' in out:
        kind = {'clay': 'clay', 'brown': 'clay', 'slate': 'slate', 'light_grey': 'flat', 'white': 'flat'}[out['cover']]
        dk = D['cover'].split(':')[1]
        if out['form'] != 'flat' and out['cover'] in ('clay', 'brown', 'slate') and dk != kind:
            df['cover'] = f'{dk}->{out["cover"]}'
    if df:
        out['differs'] = df
    return out


# ---------------------------------------------------------------- front gardens
def streets(roads, rt):
    """Road surfaces of real streets: no service roads, alleys or car parks."""
    from shapely.geometry import LineString
    d, ok = jz('roads.json.gz'), set()
    for l in d['links']:
        if d['tags'][l[3]].get('highway') in ('service', 'track', 'footway', 'path', 'cycleway'):
            continue
        g = LineString(np.array(l[4], float).reshape(-1, 2) / 10)
        ok.update(int(i) for i in rt.query(g, predicate='intersects') if roads[i].intersection(g).length > .5 * g.length
                  or roads[i].contains(g.interpolate(.5, normalized=True)))
    return [roads[i] for i in sorted(ok)]


def front(b, roads, rt, C, others):
    """Strip between the house front and the pavement of the street it faces."""
    from shapely.geometry import LineString, Point, Polygon
    from shapely.ops import nearest_points
    k, i, parts, u = b
    j = rt.query_nearest(u, max_distance=28)
    if not len(j):
        return None
    road = roads[j[0]]
    p, q = nearest_points(u, road)
    gap = p.distance(q)
    if gap < .8:
        return None
    way = LineString([p, q])
    if any(others[1][z] is not u and others[1][z].intersection(way).length > 1 for z in others[0].query(way)):
        return None                                  # another building stands in front
    d = np.array([q.x - p.x, q.y - p.y]) / gap
    t = np.array([-d[1], d[0]])
    xy = np.array(u.convex_hull.exterior.coords)
    w0, w1 = (xy @ t).min(), (xy @ t).max()
    f0 = (xy @ d).max()
    if w1 - w0 > 60:
        return None
    walk = 2.                        # pavement, about
    depth = min(gap - walk, 14)
    r = dict(gap=round(gap, 1), depth=round(depth, 1), dir=round(math.atan2(d[1], d[0]), 2))
    if depth < 2.2:                  # shops and houses straight on to the street
        return dict(r, surface='pavement', conf=.8 if depth < 1.2 else .5)
    A = lambda s, v: tuple(d * s + t * v)
    strip = Polygon([A(f0 + .4, w0), A(f0 + .4, w1), A(f0 + depth, w1), A(f0 + depth, w0)])
    r['strip'] = [[round(float(v), 1) for v in p] for p in list(strip.exterior.coords)[:4]]
    ids = others[0].query(strip)
    for z in ids:
        if others[1][z] is not u:
            strip = strip.difference(others[1][z].buffer(.3))
    if strip.area < 4:
        return dict(r, surface='pavement', conf=.4)
    ph, X, Y = C.crop(*strip.bounds, 'photo')
    m = draw([strip], X, Y, PR, ph.shape[:2])
    px = ph[m]
    if len(px) < 60 or (px.max(1) > 8).mean() < .9:
        return dict(r, surface='unknown', conf=0)
    lum = px.mean(1)
    green = ((2 * px[:, 1] - px[:, 0] - px[:, 2]) > 28) & (px[:, 1] > px[:, 0])
    shade = (lum < 45) | (lum < 78) & (px[:, 2] > px[:, 0] + 6)
    lit = ~shade
    gs = float(green[lit].mean()) if lit.mean() > .25 else float(green.mean())
    # edge towards the pavement, 0.3 to 2.3 m high in the laser survey: hedge or tall wall
    edge = LineString([A(f0 + depth - .6, w0), A(f0 + depth - .6, w1)]).buffer(.7)
    h, HX, HY = C.crop(*edge.bounds, 'h12')
    if not np.isfinite(h).any():
        h, HX, HY = C.crop(*edge.bounds, 'first')
    hv = h[draw([edge], HX, HY, HR, h.shape)]
    hv = hv[np.isfinite(hv)]
    mid = float(((hv > .55) & (hv < 2.8)).mean()) if len(hv) else 0
    ep, EX, EY = C.crop(*edge.bounds, 'photo')
    ev = ep[draw([edge], EX, EY, PR, ep.shape[:2])]
    eg = float((((2 * ev[:, 1] - ev[:, 0] - ev[:, 2]) > 25) & (ev[:, 1] > ev[:, 0])).mean()) if len(ev) else 0
    surf = 'planted' if gs > .55 else 'paved' if gs < .22 else 'mixed'
    c = np.median(px[lit & ~green], 0) if (lit & ~green).sum() > 20 else None
    r.update(surface=surf, green=round(gs, 2), hedge=bool(mid > .4 and eg > .4), edge_high=round(mid, 2))
    if r['hedge']:
        z = hv[(hv > .55) & (hv < 2.8)]
        r['hedge_h'] = round(float(np.median(z)), 1)
    if c is not None:
        r['paving'] = [int(v) for v in c]
    if shade.mean() > .5:
        r['shaded'] = round(float(shade.mean()), 2)
    r['conf'] = round(float((.9 - .8 * shade.mean()) * min(1, depth / 3) * (.6 + .8 * min(.5, abs(gs - .38)))), 2)
    return r


# ---------------------------------------------------------------- trees
def survey_trees(C, line, blds, roads, council):
    from shapely.geometry import Point, box
    from shapely.strtree import STRtree
    bt, rt = STRtree(blds), STRtree(roads)
    kind = {}
    for x, y, q in council['trees']:
        kind.setdefault((int(x // 100), int(y // 100)), []).append((x / 10, y / 10, council['kinds'][q]))
    out, used, solid = [], set(), []
    pad = 10
    for cx, cy in cell_keys(line):
        x0, y0 = cx * CELL, cy * CELL
        bx = x0 - pad, y0 - pad, x0 + CELL + pad, y0 + CELL + pad
        H, X, Y = C.crop(*bx, 'first')
        L = C.crop(*bx, 'last')[0]
        O = C.crop(*bx, 'h12')[0]
        ph = C.crop(*bx, 'photo')[0]
        ph = ph[:H.shape[0] * 5 // 2, :H.shape[1] * 5 // 2]
        p = np.asarray(Image.fromarray(ph.astype('u1')).resize(H.shape[::-1], Image.BOX)).astype('f4')
        has = p.max(-1) > 8
        green = ((2 * p[..., 1] - p[..., 0] - p[..., 2]) > 20) & has
        B = draw([blds[i] for i in bt.query(box(*bx))], X, Y, HR, H.shape)
        R = draw([roads[i] for i in rt.query(box(*bx))], X, Y, HR, H.shape)
        H0 = np.nan_to_num(H)
        thin = np.nan_to_num(H - L) > 1.2                     # laser went through: leaves and twigs
        near = ndi.distance_transform_edt(~B) * HR
        rough = ndi.generic_gradient_magnitude(H0, ndi.sobel) / 8
        # things with a hard flat or sloping top and no footprint: buildings the data lacks
        hard = (H0 > 2.4) & (np.nan_to_num(L) > 2.2) & ~thin & (near > .9) & (abs(ndi.gaussian_laplace(H0, 1.2)) < .45)
        hard = ndi.binary_opening(hard, np.hypot(*np.mgrid[-2:3, -2:3]) < 2.3)
        firm = np.zeros_like(hard)
        lb, n = ndi.label(hard)
        for q, sl in enumerate(ndi.find_objects(lb), 1):
            z = lb[sl] == q
            area = z.sum() * HR * HR
            if area < 18:
                continue
            full = np.zeros_like(hard)
            full[sl] = z
            g = rect(full, X, Y, HR)
            o = O[sl][z]
            # filled share of its rectangle, greenness, and height spread left after a plane tell roofs from crowns
            fill, gz = area / max(g[2] * g[3], 1), float(green[sl][z].mean())
            if not (x0 <= g[0] < x0 + CELL and y0 <= g[1] < y0 + CELL) or line.distance(Point(g[0], g[1])) > REACH:
                continue
            if fill < .5 or gz > .45 or min(g[2], g[3]) < 2.5 or R[sl][z].mean() > .5:
                continue
            r, c = np.nonzero(full)
            w = np.random.default_rng(q).permutation(len(r))[:500]
            pl = planes(np.c_[c[w], -r[w]] * HR, H0[r[w], c[w]].astype('f8'), np.random.default_rng(q), .2, 6)
            known = sum(p[3].sum() for p in pl) / len(w)
            if known < .72:                                         # a crown is not made of planes
                continue
            firm |= ndi.binary_dilation(full, iterations=2)
            solid.append(dict(rect=g, area=round(area, 1), low=round(float(np.percentile(H0[sl][z], 10)), 1),
                              top=round(float(np.percentile(H0[sl][z], 95)), 1),
                              in2012=bool(np.isfinite(o).mean() > .5 and np.nanmedian(o) > 2),
                              conf=round(min(1, .3 + .4 * fill + .3 * (known - .72) / .28) * (1 - gz), 2)))
        # over a building only where the laser saw through it, so roofs stay out
        T = (H0 > 2.6) & ~(firm & ~thin) & ((near > 1.2) | thin & (H0 > 6))
        T = ndi.binary_opening(T, np.ones((3, 3)))
        S = ndi.gaussian_filter(np.where(T, H0, 0), 1.6)
        peaks = []
        for r_ in (3, 5, 7):                                    # window grows with height
            lo, hi = {3: (2.6, 7), 5: (7, 13), 7: (13, 60)}[r_]
            q = (ndi.maximum_filter(S, footprint=np.hypot(*np.mgrid[-r_:r_ + 1, -r_:r_ + 1]) <= r_ + .3) == S) & T
            peaks.append(q & (H0 >= lo) & (H0 < hi))
        mk, n = ndi.label(np.any(peaks, 0), np.ones((3, 3)))
        if not n:
            continue
        top = S.max()
        cost = np.clip((top - S) / top * 60000, 0, 60000).astype('u2')
        mk = mk.astype('i4')
        mk[~T] = -1
        lab = ndi.watershed_ift(cost, mk)
        lab[~T] = 0
        for q, sl in enumerate(ndi.find_objects(np.maximum(lab, 0)), 1):
            if sl is None:
                continue
            z = lab[sl] == q
            area = z.sum() * HR * HR
            if area < 4:
                continue
            h = H0[sl][z]
            r, c = np.nonzero(z)
            w = np.maximum(h - 2, .1)
            x, y = X + (sl[1].start + (c * w).sum() / w.sum() + .5) * HR, Y - (sl[0].start + (r * w).sum() / w.sum() + .5) * HR
            if not (x0 <= x < x0 + CELL and y0 <= y < y0 + CELL):
                continue
            pt = Point(x, y)
            dist = line.distance(pt)
            if dist > REACH:
                continue
            hp = float(np.percentile(h, 98))
            th, gr = float(thin[sl][z].mean()), float(green[sl][z].mean()) if has[sl][z].mean() > .5 else None
            ro = float(np.median(rough[sl][z]))
            onroad, onb = float(R[sl][z].mean()), float(B[sl][z].mean())
            o = O[sl][z]
            h12 = float(np.nanpercentile(o, 98)) if np.isfinite(o).mean() > .5 else None
            # evidence it is a tree and not a van, a shed or a bus
            sc = .25 + .45 * min(1, th * 2) + .2 * (min(1, gr * 1.6) if gr is not None else .4) + .15 * min(1, ro / .5)
            if hp < 5 and onroad > .5 and th < .3:
                continue
            if h12 is not None and h12 < 2 and th < .3:
                sc -= .25                                       # not there in 2012 and solid now
            if onb > .4:
                sc -= .15
            if sc < .5 or th < .2 and (gr is None or gr < .3):
                continue
            t = dict(x=round(x, 1), y=round(y, 1), h=round(hp, 1), r=round(math.sqrt(area / math.pi), 1),
                     conf=round(min(sc, 1), 2), route=round(dist, 1))
            if onroad > .02 and onroad < .9:
                t['over_road'] = round(onroad, 2)
            if h12 is not None and h12 > 2.6:
                t['h2012'] = round(h12, 1)
            if gr is not None and gr < .15:
                t['not_green_2008'] = True
            best = None
            for a in range(int(x // 10) - 1, int(x // 10) + 2):
                for e in range(int(y // 10) - 1, int(y // 10) + 2):
                    for g in kind.get((a, e), ()):
                        d = math.hypot(g[0] - x, g[1] - y)
                        if d < max(3, min(t['r'], 5)) and g not in used and (best is None or d < best[0]):
                            best = d, g
            if best:
                used.add(best[1])
                t['street_tree'] = best[1][2]
                t['trunk'] = [round(best[1][0], 1), round(best[1][1], 1)]
            # colour in the photo, for copper beeches and the like
            if gr is not None:
                t['colour'] = [int(v) for v in np.median(p[sl][z], 0)]
            out.append(t)
    return out, solid


def leans(work):
    """Where roof tops appear in the photo against where the heights put them. Per cell, from align, smoothed."""
    f = os.path.join(work, 'shift.json')
    rows = json.load(open(f))['cells'] if os.path.exists(f) else []
    v = {tuple(map(int, r['cell'].split('_'))): np.subtract(r['height_building'][:2], r['photo_roof'][:2])
         for r in rows if r.get('photo_roof') and r.get('height_building')}
    def at(cx, cy):
        q = [v[a, b] for a in range(cx - 1, cx + 2) for b in range(cy - 1, cy + 2) if (a, b) in v]
        return np.clip(np.median(q, 0), -2, 2).tolist() if q else [0, 0]
    return at


def save(name, obj):
    os.makedirs(os.path.join(DATA, 'survey'), exist_ok=True)
    with open(os.path.join(DATA, 'survey', name), 'wb') as f, gzip.GzipFile('', 'wb', 9, f, mtime=0) as g:
        g.write(json.dumps(obj, separators=(',', ':'), ensure_ascii=False).encode())


SRC = {'credit': '© Environment Agency copyright and/or database right 2008, 2012, 2022',
       'licence': 'Open Government Licence v3.0', 'url': 'https://environment.data.gov.uk/survey',
       'units': 'metres in the world frame, heights above ground, angles in radians anticlockwise from east, pitch in degrees'}


def do_survey(work, s0=None, s1=None, what='all'):
    from shapely.geometry import Point, Polygon
    from shapely.strtree import STRtree
    line, C, lean = route(), Cells(work), leans(work)
    names, bs = buildings(line)
    roads = [Polygon(r[0], r[1:]).buffer(0) for g, r in ((p[0], rings_of(p[2:])) for p in jz('surface.json.gz')['polys']) if g == 0]
    us = [b[3] for b in buildings(line, 170)[1]]
    rt, bt = STRtree(roads), STRtree(us)
    street = streets(roads, rt)
    st = STRtree(street)
    local = Local(C, bt, us)
    if what in ('all', 'roofs'):
        out = []
        for z, b in enumerate(bs):
            c = b[3].centroid
            s = line.project(c)
            if s0 and not float(s0) <= s <= float(s1):
                continue
            r = survey_roof(b, C, lean(int(c.x // CELL), int(c.y // CELL)), names, local.at(c.x, c.y))
            r['s'], r['off'] = round(s), round(line.distance(b[3]), 1)
            f = front(b, street, st, C, (bt, us))
            if f:
                r['front'] = f
            out.append(r)
            if len(out) % 500 == 0:
                print(len(out), flush=True)
        out.sort(key=lambda r: r['s'])
        save('roofs.json.gz' if not s0 else 'roofs_part.json.gz', dict(source=SRC, notes=NOTES, buildings=out))
        print(len(out), 'buildings')
    if what in ('all', 'trees'):
        t, solid = survey_trees(C, line, us, roads, jz('trees.json.gz'))
        for q in t:
            q['s'] = round(line.project(Point(q['x'], q['y'])))
        t.sort(key=lambda q: q['s'])
        save('trees.json.gz', dict(source=SRC, notes=TREE_NOTES, trees=t, solid=solid))
        print(len(t), 'trees', len(solid), 'solid things without a footprint')


NOTES = {
    'cell,i': 'key and index in data/buildings.json.gz', 'src': 'height survey used for the shape',
    'moved': 'the building really stands this far east, north of its footprint; main, blocks, chimneys are true positions',
    'ridge,eaves': 'metres above ground of the main block', 'main': '[x, y, length, width, angle] of the main block',
    'form': 'flat skillion gabled hipped half_hip_or_cross multi_gable valley part_flat unclear',
    'faces': 'downhill bearing, pitch and share of each roof slope', 'blocks': 'lower or separate blocks: extensions, wings',
    'chimneys': '[x, y, top height, rise above roof], hints only: 0.5 to 1 m laser spacing misses some',
    'colour': 'RGB of the lit slope, colour corrected 2007-08 photo', 'cover': 'guess from colour',
    'data': 'what buildings.json.gz says', 'differs': 'survey minus data in metres, or data->survey',
    'front': 'depth and corners of the strip towards the nearest road, from the 2007-08 photo; may have been paved since'}
TREE_NOTES = {'solid': 'hard-topped blocks over 18 m2 with no footprint in buildings.json.gz: likely missing buildings; rect as in roofs',
              'h': 'height, 2022 composite', 'r': 'crown radius', 'route': 'distance to the R68 line',
              'x,y': 'crown centre', 'trunk,street_tree': 'matched council record of 2016'}


def do_look(work, x, y, size, out, layer='photo', scale=None):
    """Photo or heights with road edges, footprints, survey results and trees drawn on top."""
    from shapely.geometry import Polygon, box
    x, y, size = float(x), float(y), float(size)
    C = Cells(work)
    b = x - size / 2, y - size / 2, x + size / 2, y + size / 2
    a, X, Y = C.crop(*b, layer)
    r = PR if layer == 'photo' else HR
    if layer != 'photo':
        a = np.repeat(np.clip(np.nan_to_num(a) / 14 * 255, 0, 255)[..., None], 3, 2)
    k = float(scale or max(1, round(1100 / a.shape[0], 2)))
    im = Image.fromarray(a.astype('u1')).resize((int(a.shape[1] * k), int(a.shape[0] * k)), Image.BICUBIC)
    d = ImageDraw.Draw(im)
    P = lambda q: [((u - X) / r * k, (Y - v) / r * k) for u, v in q]
    for p in jz('surface.json.gz')['polys']:
        for g in rings_of(p[2:]):
            if (g.max(0) > b[:2]).all() and (g.min(0) < b[2:]).all():
                d.line(P(g) + P(g[:1]), fill=(255, 255, 0), width=1)
    B = jz('buildings.json.gz')['cells']
    f = os.path.join(DATA, 'survey', 'roofs.json.gz')
    g = os.path.join(DATA, 'survey', 'roofs_part.json.gz')
    f = g if os.path.exists(g) else f
    S = {(q['cell'], q['i']): q for q in json.loads(gzip.open(f).read())['buildings']} if os.path.exists(f) else {}
    for cx in range(int(b[0] // CELL) - 1, int(b[2] // CELL) + 2):
        for cy in range(int(b[1] // CELL) - 1, int(b[3] // CELL) + 2):
            for i, parts in enumerate(B.get(f'{cx}_{cy}', [])):
                for p in parts:
                    q = rings_of(p[9:])[0]
                    d.line(P(q) + P(q[:1]), fill=(0, 230, 255), width=1)
                v = S.get((f'{cx}_{cy}', i))
                if v and 'form' in v:
                    m = v['main']
                    if 'ridge_dir' in v:
                        l = (m[2] if angdiff(m[4] * 2, v['ridge_dir'] * 2) < 1.5 else m[3]) * .35
                        e = np.array([math.cos(v['ridge_dir']), math.sin(v['ridge_dir'])]) * l
                        d.line(P([m[:2] - e, m[:2] + e]), fill=(255, 40, 40), width=2)
                    d.text(P([m[:2]])[0], f"{v['form'][:4]} {v['eaves']:.0f}/{v['ridge']:.0f} {v.get('cover', '')[:3]}", fill=(255, 255, 255), stroke_width=1, stroke_fill=(0, 0, 0))
                    e = v.get('front', {})
                    if e.get('strip'):
                        tint = {'paved': (255, 170, 0), 'planted': (60, 255, 60), 'mixed': (200, 255, 0)}.get(e['surface'], (160, 160, 160))
                        d.line(P(e['strip'] + e['strip'][:1]), fill=tint, width=3 if e.get('hedge') else 2)
                    for c in v.get('chimneys', []):
                        u, w = P([c[:2]])[0]
                        d.rectangle((u - 3, w - 3, u + 3, w + 3), outline=(255, 120, 0))
    f = os.path.join(DATA, 'survey', 'trees.json.gz')
    if os.path.exists(f):
        for t in json.loads(gzip.open(f).read())['trees']:
            u, w = P([(t['x'], t['y'])])[0]
            q = t['r'] / r * k
            if -q < u < im.width + q and -q < w < im.height + q:
                d.ellipse((u - q, w - q, u + q, w + q), outline=(120, 255, 80) if 'street_tree' not in t else (255, 90, 255))
        for t in json.loads(gzip.open(f).read()).get('solid', []):
            m = t['rect']
            e = np.array([math.cos(m[4]), math.sin(m[4])])
            g = np.array([-e[1], e[0]])
            q = [np.array(m[:2]) + e * m[2] / 2 * i + g * m[3] / 2 * j for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1), (1, 1))]
            d.line(P(q), fill=(255, 0, 0), width=2)
    im.save(out)


if __name__ == '__main__':
    cmd, work, rest = sys.argv[1], sys.argv[2], sys.argv[3:]
    globals()['do_' + cmd](work, *rest)

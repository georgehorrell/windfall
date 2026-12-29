"""Small mesh kit for the bus: soup builder with analytic or weighted normals, ray-cast vertex AO (Blender BVH), GLB writer. Game frame (+X forward, +Y up, +Z offside)."""
import bpy, bmesh, numpy as np, math, json, struct
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt
from shapely.geometry import Polygon, MultiPolygon, LineString, box as sbox, Point
from shapely import contains_xy, affinity
from shapely.ops import unary_union

def srgb(h):
    if not isinstance(h, str): return np.array(h, float)
    h = h.lstrip('#'); h = ''.join(c * 2 for c in h) if len(h) == 3 else h
    c = np.array([int(h.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def A(*v): return np.array(v, float)
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def alpha(rough, metal): return rough * .49 if metal else .51 + .49 * rough

def corner_normals(V, T, deg=38):
    """per-corner normals: area-weighted over neighbouring faces within `deg` (weighted normals, so bevels shade cleanly)"""
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); un = unit(fn)
    key = np.round(V * 20000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    c = inv[T].reshape(-1); f = np.repeat(np.arange(len(T)), 3); o = np.argsort(c, kind='stable'); cs, fs = c[o], f[o]
    st = np.flatnonzero(np.r_[True, cs[1:] != cs[:-1]]); ln = np.diff(np.r_[st, len(cs)]); L = np.repeat(ln, ln); S = np.repeat(st, ln)
    i = np.repeat(np.arange(len(cs)), L); j = np.arange(len(i)) - np.repeat(np.r_[0, np.cumsum(L)[:-1]], L) + np.repeat(S, L)
    ok = np.einsum('ij,ij->i', un[fs[i]], un[fs[j]]) > math.cos(math.radians(deg))
    N = np.zeros((len(cs), 3)); np.add.at(N, i[ok], fn[fs[j[ok]]]); R = np.zeros_like(N); R[o] = N; return unit(R).reshape(-1, 3, 3)

class Part:
    """triangle soup: pos, normal, colour (linear rgb + coded roughness/metal), uv"""
    def __init__(s, name, mat): s.name, s.mat, s.P, s.N, s.C, s.U = name, mat, [], [], [], []; s.M = [np.eye(4)]
    def push(s, m): s.M.append(s.M[-1] @ m); return s
    def pop(s): s.M.pop()
    def add(s, V, T, col='#888888', rough=.6, metal=0, N=None, uv=None, deg=38, ao=1):
        """N per vertex or None; uv per vertex, or a scalar pair, or None"""
        V = np.asarray(V, float).reshape(-1, 3); T = np.asarray(T, int).reshape(-1, 3)
        if not len(T): return s
        a = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1); T = T[a > 1e-10]
        M = s.M[-1]; V = V @ M[:3, :3].T + M[:3, 3]; flip = np.linalg.det(M[:3, :3]) < 0
        if flip: T = T[:, ::-1]
        if N is None: n = corner_normals(V, T, deg)
        else: n = unit(np.asarray(N, float) @ np.linalg.inv(M[:3, :3]))[T]
        c = srgb(col); c = np.broadcast_to(np.atleast_2d(c), (len(V), 3)) if c.ndim == 1 else c
        c = np.c_[c, np.full(len(V), alpha(rough, metal)) if np.isscalar(rough) else [alpha(r, metal) for r in rough]]
        u = np.zeros((len(V), 2)) if uv is None else np.broadcast_to(np.asarray(uv, float), (len(V), 2))
        s.P.append(V[T]); s.N.append(n); s.C.append(c[T]); s.U.append(u[T]); return s
    def soup(s): return [np.concatenate(a) if a else np.zeros((0, 3, k)) for a, k in ((s.P, 3), (s.N, 3), (s.C, 4), (s.U, 2))]
    @property
    def tris(s): return sum(len(p) for p in s.P)

# ---- transforms
def T_(x, y, z): m = np.eye(4); m[:3, 3] = x, y, z; return m
def R_(ax, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a); m = np.eye(4); i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[ax]; m[i, i] = m[j, j] = c; m[i, j] = -s; m[j, i] = s; return m
def S_(x, y, z): return np.diag([x, y, z, 1.])
def frame(o, x, y):
    """matrix whose local x, y lie along the given directions and z = x cross y"""
    x = unit(x); z = unit(np.cross(x, y)); y = np.cross(z, x); m = np.eye(4); m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, z, o; return m

# ---- shapes: each returns (V, T)
_bc = {}
def rbox(size, bevel=.01, seg=2, center=(0, 0, 0)):
    k = tuple(np.round([*size, bevel, seg], 5))
    if k not in _bc:
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); [setattr(v, 'co', Vector([v.co[i] * size[i] for i in range(3)])) for v in bm.verts]
        if bevel > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * .49), segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.ensure_lookup_table(); bm.verts.index_update()
        _bc[k] = np.array([v.co[:] for v in bm.verts]), np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
    V, T = _bc[k]; return V + A(*center), T
def grid(P, wrap_u=False, wrap_v=False):
    """P[nu, nv, 3] -> mesh; front faces have normal du x dv"""
    nu, nv = P.shape[:2]; I = np.arange(nu * nv).reshape(nu, nv)
    if wrap_u: I = np.r_[I, I[:1]]
    if wrap_v: I = np.c_[I, I[:, :1]]
    a, b, c, d = I[:-1, :-1].ravel(), I[1:, :-1].ravel(), I[1:, 1:].ravel(), I[:-1, 1:].ravel(); return P.reshape(-1, 3), np.r_[np.c_[a, b, c], np.c_[a, c, d]]
def lathe(prof, seg=24, arc=360, axis='z'):
    """profile [(r, h)] turned about local z; walk the profile so the outside is on the right going up (outer wall up)"""
    p = A(*[list(q) for q in prof]).reshape(-1, 2); full = arc >= 360; n = seg if full else seg + 1; a = np.radians(arc) * np.arange(n) / seg
    P = np.stack([np.outer(np.cos(a), p[:, 0]), np.outer(np.sin(a), p[:, 0]), np.tile(p[:, 1], (n, 1))], -1); V, T = grid(P, wrap_u=full)
    if axis == 'x': V = V[:, [2, 0, 1]]
    if axis == 'y': V = V[:, [1, 2, 0]]
    return V, T
def tube(path, r, seg=8, closed=False, caps=True, flat=None):
    """round (or elliptical with flat=(up vector, ratio)) section along a polyline; r scalar or per point"""
    p = np.asarray(path, float); n = len(p); r = np.broadcast_to(np.asarray(r, float), (n,))
    if closed: t = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0))
    else: d = unit(np.diff(p, axis=0)); t = unit(np.r_[d[:1], d[:-1] + d[1:], d[-1:]])
    u = np.cross(t[0], A(0, 1, 0) if abs(t[0][1]) < .9 else A(1, 0, 0)); u = unit(u); P = []
    for i in range(n):
        u = unit(u - t[i] * np.dot(u, t[i])); w = np.cross(t[i], u); k = 1
        if not closed and 0 < i < n - 1: k = 1 / max(.5, np.dot(t[i], unit(p[i + 1] - p[i])))
        a = np.arange(seg) * 2 * math.pi / seg; P.append(p[i] + r[i] * k * (np.outer(np.cos(a), u) + np.outer(np.sin(a), w)))
    P = np.array(P); V, T = grid(P[:, ::-1], wrap_u=closed, wrap_v=True); T = T
    if caps and not closed:
        m = len(V); V = np.r_[V, p[:1], p[-1:]]; q = np.arange(seg); e = (n - 1) * seg
        T = np.r_[T, np.c_[np.full(seg, m), q, (q + 1) % seg][:, [0, 1, 2]], np.c_[np.full(seg, m + 1), e + (q + 1) % seg, e + q]]
    # make sure the outside is outside
    f = V[T[0]]; c = f.mean(0); nrm = np.cross(f[1] - f[0], f[2] - f[0])
    if np.dot(nrm, c - p[0] - t[0] * np.dot(c - p[0], t[0])) < 0: T = T[:, ::-1]
    return V, T
def bez(p, n=12):
    """smooth polyline through control points (Catmull-Rom)"""
    p = np.asarray(p, float); q = np.r_[[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]]; out = []
    for i in range(1, len(q) - 2):
        for t in np.arange(n) / n: a, b, c, d = q[i - 1:i + 3]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-1]])
def fillet(p, r, n=4):
    """round the corners of an open polyline"""
    p = [A(*q) for q in p]; out = [p[0]]
    for a, b, c in zip(p, p[1:], p[2:]):
        l = min(r, np.linalg.norm(a - b) * .49, np.linalg.norm(c - b) * .49); u, w = b + unit(a - b) * l, b + unit(c - b) * l
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * u + 2 * t * (1 - t) * b + t * t * w)
    return np.array(out + [p[-1]])
def rrect(x0, y0, x1, y1, r=.03, q=4): 
    r = min(r, (x1 - x0) * .499, (y1 - y0) * .499); return sbox(x0 + r, y0 + r, x1 - r, y1 - r).buffer(r, quad_segs=q) if r > 0 else sbox(x0, y0, x1, y1)
def rpoly(pts, r=.05, q=5): p = Polygon(pts); return p.buffer(-r, join_style=2).buffer(r, quad_segs=q)
def polys(g):
    if g.is_empty: return []
    return [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and p.area > 1e-7]
def rings(p): return [np.array(r.coords)[:-1] for r in (p.exterior, *p.interiors)]
def split_edges(r, gx=(), gy=()):
    """insert points where a ring crosses grid lines so triangles follow the curvature"""
    out = []; n = len(r); gx, gy = np.asarray(gx, float), np.asarray(gy, float)
    for i in range(n):
        a, b = r[i], r[(i + 1) % n]; t = [0.]
        for g, k in ((gx, 0), (gy, 1)):
            if len(g) and abs(b[k] - a[k]) > 1e-9: q = (g - a[k]) / (b[k] - a[k]); t += list(q[(q > 1e-6) & (q < 1 - 1e-6)])
        out += [a + (b - a) * q for q in sorted(set(t))]
    r = np.array(out); keep = np.linalg.norm(r - np.roll(r, 1, 0), axis=1) > 2e-4; return r[keep]
def fill(p, gx=(), gy=(), clear=.012):
    """triangulate a polygon with holes, with interior points on the given grid lines. CCW output."""
    V, E = [], []
    for r in rings(p):
        r = split_edges(r, gx, gy); n = len(r); b = len(V); V += list(r); E += [(b + i, b + (i + 1) % n) for i in range(n)]
    if len(gx) and len(gy):
        X, Y = np.meshgrid(gx, gy, indexing='ij'); q = p.buffer(-clear)
        if not q.is_empty: ok = contains_xy(q, X, Y); V += list(np.c_[X[ok], Y[ok]])
    r = delaunay_2d_cdt([Vector(v) for v in V], E, [], 0, 1e-6); W = np.array([v[:] for v in r[0]]); T = np.array([f for f in r[2] if len(f) == 3])
    c = W[T].mean(1); T = T[contains_xy(p, c[:, 0], c[:, 1])]; d = W[T]; ar = np.cross(np.c_[d[:, 1] - d[:, 0], np.zeros(len(T))], np.c_[d[:, 2] - d[:, 0], np.zeros(len(T))])[:, 2]
    T = np.where(ar[:, None] < 0, T[:, ::-1], T); return W, T[np.abs(ar) > 1e-10]
def plate(p, th, bevel=.003, back=False, seg=1, dish=0):
    """extrude a 2D polygon from z = 0 to z = th with a bevelled front edge"""
    Vs, Ts = [], []; b = 0
    def put(V, T): nonlocal b; Vs.append(V); Ts.append(np.asarray(T) + b); b += len(V)
    for q in polys(p):
        for r, sg in [(x, 1 if i == 0 else -1) for i, x in enumerate(rings(q))]:
            if (np.dot(r[:, 0], np.roll(r[:, 1], -1)) - np.dot(r[:, 1], np.roll(r[:, 0], -1))) * sg < 0: r = r[::-1]
            e = np.roll(r, -1, 0) - r; nn = np.c_[e[:, 1], -e[:, 0]]; nn = unit(nn); m = nn + np.roll(nn, 1, 0); m = m / np.maximum((m * nn).sum(1, keepdims=True), .3)
            L = [(0, 0), (0, th - bevel)] + [(-bevel * (1 - math.cos(a)), th - bevel + bevel * math.sin(a)) for a in np.linspace(0, math.pi / 2, seg + 1)[1:]] if bevel else [(0, 0), (0, th)]
            P = np.array([np.c_[r + m * o, np.full(len(r), z)] for o, z in L]).transpose(1, 0, 2); put(*grid(P, wrap_u=True))
        qi = q.buffer(-bevel, join_style=2, mitre_limit=3) if bevel else q
        for k in polys(qi):
            V, T = fill(k); put(np.c_[V, np.full(len(V), th)], T)
            if back: put(np.c_[V, np.zeros(len(V))], T[:, ::-1])
    return np.concatenate(Vs), np.concatenate(Ts)

# ---- AO and output
def weld(soup):
    P, N, C, U = [a.reshape(-1, a.shape[-1]) for a in soup]
    k = np.c_[np.round(P * 20000), np.round(N * 200), np.round(C * 400), np.round(U * 20000)].astype(np.int64)
    _, i, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); T = inv.reshape(-1, 3)
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; return P[i], N[i], C[i], U[i], T
def bvh(soups):
    P = np.concatenate([s[0] for s in soups]); return BVHTree.FromPolygons([Vector(v) for v in P.reshape(-1, 3)], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(P))])
def hemi(n, seed=1):
    i = np.arange(n) + .5; r = np.sqrt(i / n); a = i * 2.399963 + seed; return np.c_[r * np.cos(a), r * np.sin(a), np.sqrt(1 - i / n)]
def ao(tree, P, N, dist=.6, n=24, off=.004, strength=1.):
    H = hemi(n); out = np.ones(len(P)); key = np.c_[np.round(P * 5000), np.round(N * 20)].astype(np.int64); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); res = np.ones(len(idx)); rc = tree.ray_cast
    for k, i in enumerate(idx):
        nn = N[i]; t = A(0, 1, 0) if abs(nn[1]) < .9 else A(1, 0, 0); u = np.cross(t, nn); u /= np.linalg.norm(u); w = np.cross(nn, u); D = H @ np.stack([u, w, nn]); o = Vector(P[i] + nn * off); s = 0
        for d in D:
            h = rc(o, Vector(d), dist)[3]
            if h is not None: s += (1 - h / dist) ** .7
        res[k] = 1 - strength * s / n
    return res[inv.reshape(-1)]

def write_glb(path, items, extras=None):
    """items: [(name, dict(attr -> array), tris, extras)]; colours stored as sqrt in 8 bits when 'COLOR_0' is given (the game squares them)"""
    B = bytearray(); views, acc, meshes, nodes = [], [], [], []
    def put(a, target, typ, comp, norm=False, mm=False):
        while len(B) % 4: B.append(0)
        views.append(dict(buffer=0, byteOffset=len(B), byteLength=a.nbytes, target=target)); B.extend(a.tobytes())
        d = dict(bufferView=len(views) - 1, componentType=comp, count=len(a) if a.ndim > 1 else a.size, type=typ)
        if norm: d['normalized'] = True
        if mm: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(d); return len(acc) - 1
    for name, at, T, ex in items:
        a = dict(POSITION=put(at['P'].astype('<f4'), 34962, 'VEC3', 5126, mm=True), NORMAL=put(at['N'].astype('<f4'), 34962, 'VEC3', 5126))
        if 'U' in at: a['TEXCOORD_0'] = put(at['U'].astype('<f4'), 34962, 'VEC2', 5126)
        if 'C' in at: a['COLOR_0'] = put(np.round(np.clip(at['C'], 0, 1) * 255).astype('u1'), 34962, 'VEC4', 5121, norm=True)
        n = len(at['P']); I = put(T.ravel().astype('<u4' if n > 65535 else '<u2'), 34963, 'SCALAR', 5125 if n > 65535 else 5123)
        meshes.append(dict(name=name, primitives=[dict(attributes=a, indices=I, material=0)])); nodes.append(dict(name=name, mesh=len(meshes) - 1, **({'extras': ex} if ex else {})))
    while len(B) % 4: B.append(0)
    j = json.dumps(dict(asset=dict(version='2.0', generator='bus_model.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, materials=[dict(name='m')], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(B))]), separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(B)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(B), b'BIN\0') + B)

"""Surface kit for tools/cars_model.py: car bodies as smooth implicit solids, meshed finely, cut along feature outlines,
simplified, with normals from the exact surface (so reflections stay clean however few triangles are left).
Model frame: x forward, y left, z up. Bodies are built for y >= 0 and mirrored.  s = distance back from the nose."""
import numpy as np
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter1d
import meshoptimizer.simplifier as MS
import ctypes as ct
_f=MS.lib.meshopt_simplifyWithAttributes; _q=ct.c_size_t; _f.restype=_q
_f.argtypes=[ct.POINTER(ct.c_uint),ct.POINTER(ct.c_uint),_q,ct.POINTER(ct.c_float),_q,_q,ct.POINTER(ct.c_float),_q,ct.POINTER(ct.c_float),_q,ct.POINTER(ct.c_ubyte),_q,ct.c_float,ct.c_uint,ct.POINTER(ct.c_float)]

# ---------- curves and blends
class Curve:
    """Smooth curve through points; linear continuation outside."""
    def __init__(self, pts, sig=.05, step=.004, pad=.6):
        p = np.array(sorted(pts), float); a, b = p[0, 0] - pad, p[-1, 0] + pad
        self.g = np.arange(a, b + step, step)
        sl = lambda i, j: (p[j, 1] - p[i, 1]) / (p[j, 0] - p[i, 0]) if len(p) > 1 else 0
        q = np.vstack([[a, p[0, 1] - pad * sl(0, 1)], p, [b, p[-1, 1] + pad * sl(-2, -1)]]) if len(p) > 1 else np.array([[a, p[0, 1]], [b, p[0, 1]]])
        from scipy.interpolate import PchipInterpolator
        v = PchipInterpolator(q[:, 0], q[:, 1])(self.g) if len(p) > 1 else np.full_like(self.g, p[0, 1])
        self.v = gaussian_filter1d(v, sig / step, mode='nearest') if sig else v
    def __call__(self, x): return np.interp(x, self.g, self.v)
def ss(t): t = np.clip(t, 0, 1); return t * t * t * (t * (6 * t - 15) + 10)
def smax(a, b, k):
    k = np.maximum(k, 1e-5); h = np.maximum(k - np.abs(a - b), 0) / k; return np.maximum(a, b) + h * h * h * k / 6
def smin(a, b, k): return -smax(-a, -b, k)
def poly_sd(poly, u, v, r=0.):
    """signed distance to polygon (negative inside), corners rounded by r (polygon given as final outline)"""
    P = np.array(poly, float); n = len(P); u = np.asarray(u, float); v = np.asarray(v, float)
    if r:                                                            # shrink by r, then grow
        c = P.mean(0); area = .5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]); sg = np.sign(area)
        Q = []
        for i in range(n):
            a, b, d = P[i - 1], P[i], P[(i + 1) % n]; e1 = (b - a) / np.linalg.norm(b - a); e2 = (d - b) / np.linalg.norm(d - b)
            n1 = np.array([-e1[1], e1[0]]) * sg; n2 = np.array([-e2[1], e2[0]]) * sg; m = n1 + n2; Q.append(b + m * r / max(.35, 1 + n1 @ n2))
        P = np.array(Q)
    d2 = np.full(u.shape, 1e9); ins = np.zeros(u.shape, bool)
    for i in range(n):
        ax, ay = P[i]; bx, by = P[(i + 1) % n]; ex, ey = bx - ax, by - ay; wx, wy = u - ax, v - ay
        t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-12), 0, 1); d2 = np.minimum(d2, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
        c = (ay > v) != (by > v); with_ = u < (bx - ax) * (v - ay) / (by - ay + 1e-15) + ax; ins ^= c & with_
    d = np.sqrt(d2); return np.where(ins, -d, d) - r

# ---------- meshing
def grad(f, P, e=.002):
    g = np.empty_like(P)
    for i in range(3):
        a = P.copy(); b = P.copy(); a[:, i] += e; b[:, i] -= e; g[:, i] = (f(*a.T) - f(*b.T))
    return g / (2 * e)
def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def project(f, P, it=3, fix_y=None):
    for _ in range(it):
        g = grad(f, P); d = f(*P.T); st = g * (d / np.maximum((g * g).sum(1), 1e-3))[:, None]
        if fix_y is not None: st[fix_y, 1] = 0
        l = np.linalg.norm(st, axis=1, keepdims=True); P = P - st * np.minimum(1, .02 / np.maximum(l, 1e-9))
    return P
def mesh_sdf(f, lo, hi, h, half=False, it=3):
    lo = np.array(lo, float); hi = np.array(hi, float); n = np.ceil((hi - lo) / h).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]; vol = np.empty(n, np.float32)
    for i in range(0, n[0], 24):
        X, Y, Z = np.meshgrid(ax[0][i:i + 24], ax[1], ax[2], indexing='ij'); vol[i:i + 24] = f(X.ravel(), Y.ravel(), Z.ravel()).reshape(X.shape)
    V, F, _, _ = marching_cubes(vol, 0.); V = V * h + lo; F = F[:, ::-1]
    fy = None
    if half: fy = V[:, 1] < 1e-6; V[fy, 1] = 0
    V = project(f, V, it, fy); V, F = weld(V, F)
    n_ = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); g = grad(f, V[F].mean(1))
    if ((n_ * g).sum(1) < 0).mean() > .5: F = F[:, ::-1]
    return V, F
def weld(V, F, tol=1e-5):
    q = np.round(V / tol).astype(np.int64); _, i, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); F = inv[F]
    ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); return V[i], F[ok]
def split(V, F, dfun, cell=.012, snap=.12):
    """cut triangles where dfun(V) = 0"""
    d = dfun(V); d = np.where(np.abs(d) < snap * cell, 0, d); sg = np.sign(d); f = sg[F]; cross = (f.max(1) > 0) & (f.min(1) < 0)
    if not cross.any(): return V, F
    keep = F[~cross]; C = F[cross]; E = {}; newV = []; out = []; nV = len(V)
    def cut(a, b):
        k = (a, b) if a < b else (b, a)
        if k not in E: t = d[k[0]] / (d[k[0]] - d[k[1]]); newV.append(V[k[0]] * (1 - t) + V[k[1]] * t); E[k] = nV + len(newV) - 1
        return E[k]
    for tri in C:
        s = sg[tri]; z = np.where(s == 0)[0]
        if len(z) == 1:
            i = z[0]; a, b, c = tri[i], tri[(i + 1) % 3], tri[(i + 2) % 3]; m = cut(b, c); out += [(a, b, m), (a, m, c)]
        else:
            i = [k for k in range(3) if s[k] != s[(k + 1) % 3] and s[k] != s[(k + 2) % 3]][0]; a, b, c = tri[i], tri[(i + 1) % 3], tri[(i + 2) % 3]
            m, n = cut(a, b), cut(a, c); out += [(a, m, n), (m, b, c), (m, c, n)]
    V2 = np.vstack([V, np.array(newV)]) if newV else V; return weld(V2, np.vstack([keep, np.array(out, dtype=F.dtype)]))
def compact(V, F, *attrs):
    u, inv = np.unique(F, return_inverse=True); return (V[u], inv.reshape(F.shape)) + tuple(a[u] for a in attrs)
def simplify(V, N, F, target, err=.01, wn=.35, lock=None, attrs=None, wa=None, opt=0):
    """V may hold duplicated positions along region borders: the simplifier keeps those seams together"""
    if len(F) <= target: return F
    A = N.astype(np.float32); w = np.full(3, wn, np.float32)
    if attrs is not None: A = np.hstack([A, attrs.astype(np.float32)]); w = np.concatenate([w, np.asarray(wa, np.float32)])
    idx = np.ascontiguousarray(F, np.uint32).ravel(); dst = np.zeros(len(idx), np.uint32); A = np.ascontiguousarray(A, np.float32); P = np.ascontiguousarray(V, np.float32)
    n = MS.simplify_with_attributes(dst, idx, P, A, w, target_index_count=target * 3, target_error=err, vertex_lock=lock, options=opt)
    return dst[:n].reshape(-1, 3).astype(np.int64)
def smooth_normals(V, F, angle=35):
    """splits vertices at creases; returns V, N, F"""
    P, G = weld(V, F, 1e-5); fn = np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]]); ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-12; G = G[ok]; fn = fn[ok]; un = norm(fn); c = np.cos(np.radians(angle))
    inc = [[] for _ in range(len(P))]
    for i, t in enumerate(G):
        for k in t: inc[k].append(i)
    key = {}; oV = []; oN = []; oF = np.empty_like(G)
    for i, t in enumerate(G):
        for j, k in enumerate(t):
            I = np.array(inc[k]); I = I[un[I] @ un[i] > c]; n = norm(fn[I].sum(0)); q = (k,) + tuple(np.round(n, 2))
            if q not in key: key[q] = len(oV); oV.append(P[k]); oN.append(n)
            oF[i, j] = key[q]
    return np.array(oV).reshape(-1, 3), np.array(oN).reshape(-1, 3), oF

# ---------- draped detail: points on a surface along a drawn path
def hit(f, A, B, n=90):
    """first crossing from outside going A -> B, arrays (k,3); returns points and a mask"""
    t = np.linspace(0, 1, n); k = len(A); P = A[:, None] + (B - A)[:, None] * t[None, :, None]; d = f(*P.reshape(-1, 3).T).reshape(k, n)
    ins = d < 0; ok = ins.any(1); i = np.argmax(ins, 1); i = np.maximum(i, 1); a = t[i - 1].copy(); b = t[i].copy()
    for _ in range(18):
        m = (a + b) / 2; q = f(*(A + (B - A) * m[:, None]).T) < 0; b = np.where(q, m, b); a = np.where(q, a, m)
    return A + (B - A) * b[:, None], ok
def resample(path, step, closed=False):
    p = np.array(path, float)
    if closed: p = np.vstack([p, p[:1]])
    o = [p[0]]
    for a, b in zip(p[:-1], p[1:]):
        n = max(1, int(np.ceil(np.linalg.norm(b - a) / step - 1e-6))); o += [a + (b - a) * (i + 1) / n for i in range(n)]
    return np.array(o)
def ribbon(P, N, w, lift=.0015, closed=False, prof=None):
    """strip along points P with surface normals N. prof: list of (offset across in widths, lift, normal tilt); returns V, N, F, column index"""
    n = len(P); T = np.gradient(P, axis=0) if not closed else (np.roll(P[:-1], -1, 0) - np.roll(P[:-1], 1, 0))
    if closed: T = np.vstack([T, T[:1]])
    T = norm(T); S = norm(np.cross(N, T)); prof = prof or [(-.5, 0, 0), (.5, 0, 0)]; m = len(prof); w = np.broadcast_to(w, (n,))[:, None]
    V = np.stack([P + S * o * w + N * (lift + l) for o, l, _ in prof], 1).reshape(-1, 3); M = np.stack([norm(N + S * t) for _, _, t in prof], 1).reshape(-1, 3)
    F = []
    for i in range(n - 1):
        for j in range(m - 1): a = i * m + j; F += [(a, a + m, a + 1), (a + 1, a + m, a + m + 1)]
    F = np.array(F); t = np.cross(V[F[0, 1]] - V[F[0, 0]], V[F[0, 2]] - V[F[0, 0]])
    if t @ N[0] < 0: F = F[:, ::-1]
    return V, M, F, np.tile(np.arange(m), n)

# ---------- primitives
def box(lo, hi, bevel=0.):
    x0, y0, z0 = lo; x1, y1, z1 = hi
    if not bevel:
        V = np.array([[x, y, z] for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)], float)
        F = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]]); return V, F
    from scipy.spatial import ConvexHull
    b = bevel; P = []
    for x, i in ((x0, 1), (x1, -1)):
        for y, j in ((y0, 1), (y1, -1)):
            for z, k in ((z0, 1), (z1, -1)): P += [[x, y + j * b, z + k * b], [x + i * b, y, z + k * b], [x + i * b, y + j * b, z]]
    P = np.array(P); H = ConvexHull(P); F = H.simplices.copy(); c = P.mean(0)
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); fl = ((P[F[:, 0]] - c) * n).sum(1) < 0; F[fl] = F[fl][:, ::-1]; return P, F
def lathe(prof, n, axis='y', a0=0, a1=2 * np.pi):
    """prof [(axial, radius)...] revolved about the y axis"""
    full = abs(a1 - a0 - 2 * np.pi) < 1e-6; k = n if full else n + 1; A = a0 + (a1 - a0) * np.arange(k) / n; m = len(prof); p = np.array(prof, float)
    V = np.stack([np.outer(np.cos(A), p[:, 1]), np.tile(p[:, 0], (k, 1)), np.outer(np.sin(A), p[:, 1])], -1).reshape(-1, 3); F = []
    for i in range(n):
        for j in range(m - 1):
            a, b = i * m + j, ((i + 1) % k) * m + j
            if p[j, 1] > 1e-6: F.append((a, a + 1, b))
            if p[j + 1, 1] > 1e-6: F.append((a + 1, b + 1, b))
    return V, np.array(F)
def tube(path, r, n=6, closed=False, caps=True):
    P = np.array(path, float); T = np.gradient(P, axis=0) if len(P) > 2 else np.repeat((P[1] - P[0])[None], 2, 0); T = norm(T); R = np.broadcast_to(r, (len(P),)); ref = np.array([0, 1., 0]) if abs(T[0][1]) < .8 else np.array([1., 0, 0]); V = []
    for p, t, q in zip(P, T, R):
        u = norm(np.cross(ref, t)); ref2 = np.cross(t, u); A = np.arange(n) / n * 2 * np.pi; V.append(p + q * (np.outer(np.cos(A), u) + np.outer(np.sin(A), ref2))); ref = ref2
    V = np.vstack(V); F = []
    for i in range(len(P) - 1):
        for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; F += [(a, b, a + n), (b, b + n, a + n)]
    if caps:
        for i in range(1, n - 1): F.append((0, i + 1, i)); e = (len(P) - 1) * n; F.append((e, e + i, e + i + 1))
    return V, np.array(F)

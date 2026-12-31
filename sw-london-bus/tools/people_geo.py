"""Geometry helpers for people_model.py: parts, subdivision, coats grown from the body, hats, scarves, bags. Metres; x forward, y up, z = their right."""
import numpy as np, bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree, ConvexHull
from people_mh import *
B = {b: i for i, b in enumerate(BONES)}; NB = len(BONES)
SK, SKIN, HAIR, TOP, BOT, ACC, BAG, SHOE = 0, 1, 2, 3, 4, 5, 6, 7        # tint slots; 0 = colours stay as painted
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def fbm(p, f=1., seed=0, oct=3):
    p = np.asarray(p, float) * f; r = np.random.RandomState(seed); o = 0; a = 1
    for i in range(oct):
        d = r.randn(5, p.shape[-1]); d /= np.linalg.norm(d, axis=1, keepdims=True); ph = r.rand(5) * 6.28
        o = o + a * np.sin(p @ d.T * 2.2 + ph + 1.3 * np.sin(p @ d[::-1].T * 1.3 + ph[::-1])).mean(-1); a *= .5; p = p * 2.03
    return o
class Part:
    """V vertices, F triangles, uv per corner (tile coordinates 0..1, v down), W bone weights, tile, slot, tris = near-LOD budget"""
    def __init__(s, V, F, uv, W, tile, slot, tris=None, N=None, name=''):
        F = np.asarray(F); uv = np.asarray(uv, float)
        if F.shape[1] == 4: F, uv = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]), np.concatenate([uv[:, [0, 1, 2]], uv[:, [0, 2, 3]]])
        ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, uv = F[ok], uv[ok]
        u, inv = np.unique(F, return_inverse=True); s.V = np.asarray(V, float)[u]; s.F = inv.reshape(-1, 3); s.W = np.asarray(W, float)[u]; s.uv = uv; s.tile = tile; s.slot = slot; s.tris = tris or len(s.F); s.name = name or tile
        s.N = N[u] if N is not None else weld_normals(s.V, s.F); s.ao = np.ones(len(s.V))
    def keep(s, m): return Part(s.V, s.F[m], s.uv[m], s.W, s.tile, s.slot, s.tris, s.N, s.name)
def normals(V, F):
    n = np.zeros_like(V); f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for i in range(3): np.add.at(n, F[:, i], f)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
def weld_normals(V, F, tol=1e-5):
    k = np.round(V / tol).astype(np.int64); _, i = np.unique(k, axis=0, return_inverse=True); i = i.ravel(); return normals_i(V, F, i)
def normals_i(V, F, i):
    n = np.zeros((i.max() + 1, 3)); f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for c in range(3): np.add.at(n, i[F[:, c]], f)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; return n[i]
def bvh(V, F): return BVHTree.FromPolygons([Vector(p) for p in V], [tuple(int(i) for i in f) for f in F])
def tri(F): return np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
def subdiv(V, Q, W):
    """linear quad split; positions then get a light smooth so the facets vanish"""
    E = {}; V = list(V); W = list(W); out = []
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in E: E[k] = len(V); V.append((V[a] + V[b]) / 2); W.append((W[a] + W[b]) / 2)
        return E[k]
    for q in Q:
        a, b, c, d = q; m = [mid(a, b), mid(b, c), mid(c, d), mid(d, a)]; ce = len(V); V.append((V[a] + V[b] + V[c] + V[d]) / 4); W.append((W[a] + W[b] + W[c] + W[d]) / 4)
        out += [[a, m[0], ce, m[3]], [m[0], b, m[1], ce], [ce, m[1], c, m[2]], [m[3], ce, m[2], d]]
    return np.array(V), np.array(out), np.array(W)
def laplace(V, Q, n=1, k=.5, fixed=None, vals=None):
    X = V if vals is None else vals; E = np.unique(np.sort(np.concatenate([Q[:, [i, (i + 1) % Q.shape[1]]] for i in range(Q.shape[1])]), 1), axis=0); E = E[E[:, 0] != E[:, 1]]
    deg = np.zeros(len(V)); np.add.at(deg, E[:, 0], 1); np.add.at(deg, E[:, 1], 1); deg = np.maximum(deg, 1)[:, None]
    for _ in range(n):
        s = np.zeros_like(X); np.add.at(s, E[:, 0], X[E[:, 1]]); np.add.at(s, E[:, 1], X[E[:, 0]]); Y = X + k * (s / deg - X)
        if fixed is not None: Y[fixed] = X[fixed]
        X = Y
    return X
def outward(V, Q):
    c = V[Q].mean(1); n = np.cross(V[Q[:, 1]] - V[Q[:, 0]], V[Q[:, 2]] - V[Q[:, 0]]); d = c - [c[:, 0].mean(), 0, 0]; d[:, 1] = 0; return (n * d).sum() > 0

class Body:
    def __init__(s, **k):
        s.dm = morph(**k); s.v = to3(s.dm); b = gverts('body'); s.floor = s.v[b, 1].min(); s.v[:, 1] -= s.floor; s.J = to3(joints(s.dm)); s.J[:, 1] -= s.floor
        s.h = s.v[b, 1].max(); s.W = BW.copy(); q = np.setdiff1d(np.unique(BF), b); q = q[BW[q, 0] > .999]; s.tb = b      # helper vertices the weight file does not cover take the body's
        s.W[q] = s.near_w(s.v[q], 4); s.bF = BF[group('body')]; s.skin = bvh(s.v, tri(s.bF)); s.torso = b[s.arm(s.W[b]) < .3]
        s.eye = to3(joint(s.dm, 'joint-l-eye')) - [0, s.floor, 0]
    AR = [B[n + '_' + e] for e in 'lr' for n in ('upperarm', 'lowerarm', 'hand', 'fing', 'fing2', 'thumb')]
    def arm(s, W): return W[..., s.AR].sum(-1)
    def near_w(s, P, k=6, sel=None):
        idx = s.tb if sel is None else sel; d, i = cKDTree(s.v[idx]).query(P, k); w = 1 / (d + 2e-3) ** 2; w /= w.sum(1, keepdims=True); return (s.W[idx][i] * w[..., None]).sum(1)
    def fit(s, a): return to3(fit(a, s.dm)) - [0, s.floor, 0]
def body_part(b, crop, tile, slot, tris, mask=None, name='', push=0.):
    """faces of the body mesh whose base UV lies in the crop (image coordinates)"""
    m = np.where(group('body'))[0]; uv = BUV[BFT[m]].copy(); uv[..., 1] = 1 - uv[..., 1]; c = uv.mean(1); k = (c[:, 0] > crop[0]) & (c[:, 1] > crop[1]) & (c[:, 0] < crop[2]) & (c[:, 1] < crop[3])
    if mask is not None: k &= mask(b.v[BF[m]].mean(1))
    uv = (uv[k] - crop[:2]) / (np.array(crop[2:]) - crop[:2]); V = b.v + (weld_normals(b.v, tri(b.bF)) * push if np.any(push) else 0); return Part(V, BF[m][k], uv, b.W, tile, slot, tris, name=name)
def asset_part(b, kind, name, crop, tile, slot, tris, push=0., rigid=None, mask=None):
    """faces of a fitted MakeHuman garment whose UVs lie in the crop (x0, y0, x1, y1, image coordinates)"""
    a = asset(kind, name); V = b.fit(a); uv = a['uv'][a['FT']].copy(); uv[..., 1] = 1 - uv[..., 1]; c = uv.mean(1); m = (c[:, 0] > crop[0]) & (c[:, 1] > crop[1]) & (c[:, 0] < crop[2]) & (c[:, 1] < crop[3])
    if mask is not None: m &= mask(V[a['F']].mean(1))
    W = (b.W[a['ref']] * np.clip(a['w'], 0, 1)[..., None]).sum(1); W /= W.sum(1, keepdims=True) + 1e-9
    if rigid: W = np.zeros_like(W); W[:, B[rigid]] = 1
    F = a['F'][m]; N = weld_normals(V, tri(F)); V = V + N * push
    return Part(V, F, (uv[m] - crop[:2]) / (np.array(crop[2:]) - crop[:2]), W, tile, slot, tris, N, name)

def slice_radius(P, y, band, th, ease=0., c=None):
    """support of the convex hull of the slice around height y, as a radius per angle"""
    S = P[np.abs(P[:, 1] - y) < band][:, [0, 2]]; H = S[ConvexHull(S).vertices]; c = np.array([(H[:, 0].min() + H[:, 0].max()) / 2, 0.]) if c is None else c; H = H - c; D = np.roll(H, -1, 0) - H; r = np.zeros(len(th))
    for a, e in zip(H, D):
        den = np.cos(th) * e[1] - np.sin(th) * e[0]; den = np.where(abs(den) < 1e-9, 1e-9, den); t = (a[0] * e[1] - a[1] * e[0]) / den; u = (a[0] * np.sin(th) - a[1] * np.cos(th)) / den; r = np.where((u >= -1e-6) & (u <= 1 + 1e-6) & (t > 0), np.maximum(r, t), r)
    return c, r + ease
def seam(E, keep, by):
    """the points of the lower edge in the order in which the edge runs (sorted by angle alone, neighbours can swap and the skirt sewn on leaves slits)"""
    s = set(keep.tolist()); nb = {}
    for a, b in E:
        if a in s and b in s: nb.setdefault(a, []).append(b); nb.setdefault(b, []).append(a)
    p = [int(by[0])]
    while (q := [n for n in nb.get(p[-1], []) if n not in p[-2:] and (n not in p)]): p.append(q[0])
    at = {int(v): i for i, v in enumerate(by)}
    if len(p) != len(by) or p[0] not in nb[p[-1]]: print('SEAM open', len(p), len(by)); return by
    d = np.diff([at[v] for v in p]); return np.array(p if (d == 1).sum() >= (d == -1).sum() else p[:1] + p[:0:-1])
def coat(b, tile, hem=.0, ease=.02, sleeve=.014, quilt=0., rows=.075, flare=.05, wrinkle=.004, tris=1900, slot=TOP, sleeves=True, slim=False, seed=1, waist=0., drop=None, name='coat'):
    """Outer garment: MakeHuman's clothing helper shell pushed outwards, plus a skirt grown from its lower edge down to `hem` metres below the hip line.
    Tile layout: v 0..0.62 torso (u = angle, back seam at 0 and 1, front at .5; v = height below the collar, 1.12 m deep), .65..1 sleeve (u = angle, v = shoulder to cuff)."""
    v = b.v; J = b.J; Q = BF[group('helper-tights')]; c = v[Q].mean(1); W = b.W; arm = b.arm(W); yh = J[B['thigh_l'], 1] + .02; yn = J[B['neck_01'], 1] + .012; keep = (c[:, 1] > yh) & (c[:, 1] < yn + .01)
    for s in 'lr':                                                     # stop at the wrist
        a, e = J[B['lowerarm_' + s]], J[B['hand_' + s]]; d = (e - a) / np.linalg.norm(e - a); keep &= ~((c[:, 2] * (-1 if s == 'l' else 1) > .1) & ((c - a) @ d > np.linalg.norm(e - a) + .004) & (arm[Q].mean(1) > .5))
    if not sleeves: keep &= arm[Q].mean(1) < .5
    Q = Q[keep]; u, inv = np.unique(Q, return_inverse=True); Q = inv.reshape(-1, 4); V = v[u].copy(); W = W[u].copy(); A = arm[u]; ed = {}
    if not outward(V, Q): Q = Q[:, ::-1]
    for q in Q:
        for i in range(4): k = tuple(sorted((q[i], q[(i + 1) % 4]))); ed[k] = ed.get(k, 0) + 1
    bd = np.unique([k for k, n in ed.items() if n == 1]); hemv = bd[(V[bd, 1] < yh + .09) & (A[bd] < .4)]; V[hemv, 1] = yh
    n = normals(V, tri(Q)); n = laplace(V, Q, 3, .6, vals=n); n /= np.linalg.norm(n, axis=1, keepdims=True); aw = smooth(.3, .8, A); V = V + n * (ease * (1 - aw) + sleeve * aw)[:, None]
    # bridge the hollows of the torso the way cloth does
    tor = A < .5; grid = np.linspace(-np.pi, np.pi, 73); ys = np.arange(yh, J[B['upperarm_l'], 1] - .08, .03); tv = b.v[b.torso]; R = [slice_radius(tv, y, .03, grid) for y in ys]; ce = np.array([r[0] for r in R]); rr = np.array([r[1] for r in R]); fy = np.clip((V[:, 1] - yh) / .03, 0, len(ys) - 1.001); iy = fy.astype(int); fr = fy - iy
    cx = ce[iy, 0] * (1 - fr) + ce[iy + 1, 0] * fr; ig = (np.arctan2(V[:, 2], V[:, 0] - cx) + np.pi) / (2 * np.pi) * 72; i0 = np.clip(ig.astype(int), 0, 71); fg = ig - i0; g = lambda k: rr[k, i0] * (1 - fg) + rr[k, i0 + 1] * fg
    if not slim:                                                       # a jacket hangs from the chest and shoulder blades: below them it never follows the body back in, it only gives a little
        k_ = (drop if drop is not None else .994 - .012 * waist)
        for i in range(len(ys) - 2, -1, -1): rr[i] = np.maximum(rr[i], rr[i + 1] * k_)
    want = g(iy) * (1 - fr) + g(iy + 1) * fr + ease * (1 - .5 * waist * np.exp(-((V[:, 1] - J[B['spine_01'], 1] - .03) / .09) ** 2)); rad = np.maximum(np.hypot(V[:, 0] - cx, V[:, 2]), .02); use = tor * smooth(ys[-1] + .04, ys[-1] - .06, V[:, 1]) * smooth(.45, .15, A) * (.35 if slim else 1)
    k = 1 + use * (want / rad - 1); V[:, 0] = cx + (V[:, 0] - cx) * k; V[:, 2] *= k; V = laplace(V, Q, 2, .4, fixed=hemv)
    # skirt
    c0 = np.array([ce[0, 0], 0.]); th = np.arctan2(V[hemv, 2], V[hemv, 0] - c0[0]); o = seam([k for k, n_ in ed.items() if n_ == 1], hemv, hemv[np.argsort(th)]); th = np.arctan2(V[o, 2], V[o, 0] - c0[0]); j = int(np.argmin(th)); o = np.roll(o, -j); th = np.sort(th); ho = max(hem, .03); nr = max(1, int(np.ceil(ho / .055))); r0 = np.hypot(V[o, 0] - c0[0], V[o, 2]); prev = o; rp = r0; nV, nW, nQ = [V], [W], [Q]; cnt = len(V)
    for r in range(1, nr + 1):
        y = yh - ho * r / nr; f = r / nr; rn = np.maximum(r0 * (1 - .3 * f), slice_radius(tv, y, .03, th, ease * .9, c0)[1]) + flare * f * ho; rn = np.maximum(rn, rp - .012); rp = rn; rn = rn + .2 * flare * f * (np.sin(th * 7 + seed) + .7 * np.sin(th * 11 + 2.1 * seed))
        P = np.stack([c0[0] + np.cos(th) * rn, np.full(len(o), y), np.sin(th) * rn], 1); wt = smooth(-.03, .17, yh - y) * .96; L = smooth(.09, -.09, P[:, 2]); kn = smooth(J[B['calf_l'], 1] + .06, J[B['calf_l'], 1] - .2, y) * .5; w = np.zeros((len(o), NB)); hs = smooth(0, .1, yh - y)
        w[:, 0] = 1 - wt; w[:, B['thigh_l']] = wt * L * (1 - kn); w[:, B['thigh_r']] = wt * (1 - L) * (1 - kn); w[:, B['calf_l']] = wt * L * kn; w[:, B['calf_r']] = wt * (1 - L) * kn; w = W[o] * (1 - hs) + w * hs
        ids = np.arange(cnt, cnt + len(o)); cnt += len(o); nV.append(P); nW.append(w); nQ.append(np.stack([prev, np.roll(prev, -1), np.roll(ids, -1), ids], 1)); prev = ids
    V, W = np.concatenate(nV), np.concatenate(nW); sk = np.concatenate(nQ[1:]); body = nQ[1]; sk = sk if outward(V, body) else sk[:, ::-1]; Q = np.concatenate([Q, sk])
    V, Q, W = subdiv(V, Q, W); V = laplace(V, Q, 1, .35); A = b.arm(W); isarm = A > .5; n = normals(V, tri(Q))
    # arm coordinates, wrinkles, quilting
    el = np.minimum(np.linalg.norm(V - J[B['lowerarm_l']], axis=1), np.linalg.norm(V - J[B['lowerarm_r']], axis=1)); dsp = wrinkle * fbm(V * [1, 1.8, 1], 14, seed) * (1 + 1.6 * np.exp(-(el / .09) ** 2)); st, at, aa = np.zeros((3, len(V)))
    for s in 'lr':
        a, m1, e = J[B['upperarm_' + s]], J[B['lowerarm_' + s]], J[B['hand_' + s]]; l1, l2 = np.linalg.norm(m1 - a), np.linalg.norm(e - m1); q = (V[:, 2] < 0) == (s == 'l'); d1, d2 = (m1 - a) / l1, (e - m1) / l2; t1 = (V - a) @ d1; t2 = (V - m1) @ d2; far = (V - m1) @ (d1 + d2) > 0
        t = np.where(far, l1 + np.maximum(t2, 0), np.minimum(t1, l1)); base = np.where(far[:, None], m1 + t2[:, None] * d2, a + t1[:, None] * d1); d = np.where(far[:, None], d2, d1); x = np.cross(d, [0, 1., 0]); x /= np.linalg.norm(x, axis=1, keepdims=True); yy = np.cross(x, d); r = V - base; ang = np.arctan2((r * x).sum(1), (r * yy).sum(1)) * (1 if s == 'l' else -1); st = np.where(q, t, st); at = np.where(q, t / (l1 + l2), at); aa = np.where(q, ang, aa)
    if quilt: ph = np.where(isarm, st, yn - V[:, 1]) / rows; dsp += quilt * (np.abs(np.sin(np.pi * ph)) ** .6 - .6) * (1 + .25 * fbm(V, 25, seed + 3)) * smooth(0, .03, yn + .03 - V[:, 1])
    V = V + n * dsp[:, None]
    cq = V[Q].mean(1); fa = A[Q].mean(1) > .5; un = lambda a, ref: a - 2 * np.pi * np.round((a - ref[:, None]) / (2 * np.pi)); a = un(np.arctan2(V[:, 2], V[:, 0] - c0[0])[Q], np.arctan2(cq[:, 2], cq[:, 0] - c0[0])); uv = np.zeros((len(Q), 4, 2)); uv[..., 0] = .5 + a / (2 * np.pi); uv[..., 1] = np.clip((yn - V[Q][..., 1]) / 1.12, 0, 1) * .62
    s0 = un(aa[Q], aa[Q][:, 0]); uv[fa, :, 0] = (.5 + s0 / (2 * np.pi))[fa]; uv[fa, :, 1] = (.65 + .34 * np.clip(at[Q], 0, 1))[fa]
    P = Part(V, Q, uv, W, tile, slot, tris, name=name); P.yn = yn; return P
def grid_part(P, W, tile, slot, tris, closed=True, uv=(0, 0, 1, 1), name='', flip=False):
    """P[row][col] points -> quads"""
    n, m = P.shape[:2]; id = np.arange(n * m).reshape(n, m); Q, U = [], []; f = lambda a, c: [uv[0] + (uv[2] - uv[0]) * c / (m if closed else m - 1), uv[1] + (uv[3] - uv[1]) * a / (n - 1)]
    for i in range(n - 1):
        for j in range(m if closed else m - 1):
            k = (j + 1) % m; Q.append([id[i, j], id[i + 1, j], id[i + 1, k], id[i, k]]); U.append([f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)])
    Q, U = np.array(Q), np.array(U)
    if flip: Q, U = Q[:, ::-1], U[:, ::-1]
    return Part(P.reshape(-1, 3), Q, U, W.reshape(-1, NB), tile, slot, tris, name=name)
def solid(P, *a, **k):
    """grid_part wound so that a closed surface faces outwards"""
    n, m = P.shape[:2]; V = P.reshape(-1, 3); c = V.mean(0); id = np.arange(n * m).reshape(n, m); a0, b0, c0 = id[:-1], id[1:], np.roll(id, -1, 1)[1:]; vol = np.einsum('ijk,ijk->', V[a0] - c, np.cross(V[b0] - c, V[c0] - c)); return grid_part(P, *a, flip=vol < 0, **k)
def bw(shape, **k):
    W = np.zeros(tuple(shape) + (NB,))
    for b_, w in k.items(): W[..., B[b_]] = w
    return W
def scarf(b, coatp, tile='knit', tris=520, r=.040, slot=ACC, seed=3, tail=.38):
    J = b.J; y0 = J[B['neck_01'], 1] + .035; c = (J[B['neck_01'], 0] + J[B['head'], 0]) / 2 + .004; n, m = 40, 12; P = np.zeros((m + 1, n, 3)); th = np.linspace(-np.pi, np.pi, n, endpoint=False); nr = np.linalg.norm(b.v[b.torso][np.abs(b.v[b.torso][:, 1] - y0) < .012][:, [0, 2]] - [c, 0], axis=1).max(); nr = min(nr, .078)
    for j in range(m + 1):
        a = 2 * np.pi * j / m; R = nr + r * .62 + .007 * np.sin(5 * th + seed) + .005 * np.sin(9 * th + a * 2); rr = r * (.8 + .2 * np.sin(3 * th + 1) + .10 * np.sin(4 * a + 3 * th)); up = -.022 * np.cos(th) - .004
        P[j] = np.stack([c + np.cos(th) * (R + rr * .72 * np.cos(a)), y0 + up + rr * 1.15 * np.sin(a), np.sin(th) * (R + rr * .72 * np.cos(a))], 1)
    e = P[4, 0] - P[0, 0]; parts = [solid(P, bw(P.shape[:2], neck_01=.45, spine_03=.55), tile, slot, tris, uv=(0, 0, 1, .5), name='scarf')]
    if tail:
        T = bvh(coatp.V, coatp.F)
        for z0, l, wd, lift, sl in ((.050, tail, .088, .012, -.05), (-.012, tail * .78, .080, .026, -.10)):      # two ends, one lying over the other
            C = []
            for i in range(12):
                y = y0 - .020 - l * i / 11; z = z0 + sl * l * i / 11; h = T.ray_cast(Vector((1, y, z)), Vector((-1, 0, 0)))[0]; C.append([(h.x if h else .12) + lift + (.010 if i < 2 else 0), y, z])
            C = np.array(C); C[1:-1, 0] = np.maximum(C[1:-1, 0], (C[:-2, 0] + C[2:, 0]) / 2); a = np.linspace(0, 2 * np.pi, 10, endpoint=False); G = np.array([[c + [np.sin(q) * .010, 0, np.sign(np.cos(q)) * abs(np.cos(q)) ** .5 * wd / 2 * (1 + .10 * np.sin(i * .9 + z0 * 40))] for q in a] for i, c in enumerate(C)])
            parts.append(solid(G, bw(G.shape[:2], spine_03=.6, spine_02=.4), tile, slot, 130, uv=(0, .5, .8, 1), name='tail'))
    return parts
def cap(b, tile, low, off=.012, slot=ACC, tris=420, puff=0., top=0., cuff=.0, name='hat', n=36, m=12, uv=(0, 0, 1, 1), shape=None, bone='head'):
    """hat shell: rays from the middle of the head out to the scalp. low(theta) = height of the edge above the eye line"""
    ce = np.array([b.J[B['head'], 0] + .010, b.eye[1] + .015, 0.]); th = np.linspace(-np.pi, np.pi, n, endpoint=False); P = np.zeros((m + 1, n, 3)); hv = b.v[b.tb]; hv = hv[hv[:, 1] > b.eye[1] - .02]; rz = np.sort(np.abs(hv[hv[:, 1] > b.eye[1] + .05][:, 2]))[-3]
    for k, t in enumerate(th):
        lo = np.arctan2(low(t) - .015, .09)
        for i in range(m + 1):
            el = np.pi / 2 - (np.pi / 2 - lo) * i / m; d = np.array([np.cos(el) * np.cos(t), np.sin(el), np.cos(el) * np.sin(t)]); h = b.skin.ray_cast(Vector(ce + d * .4), Vector(-d))[0]; r = np.linalg.norm(np.array(h) - ce) if h else .1
            if d[1] < .4 and abs(d[2]) > .75: r = min(r, rz + .006)      # ears are pressed flat
            P[i, k] = ce + d * (r + off + puff * np.sin(np.pi * min(1, i / m * 1.05)) + (cuff if i >= m - 3 else 0)) + [0, top * np.cos(np.pi / 2 * i / m) ** 2, 0]
    if shape: P = shape(P, ce, th)
    Q = laplace(P.reshape(-1, 3), np.array([[i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n] for i in range(m) for j in range(n)]), 2, .3).reshape(P.shape); Q[0] = Q[0].mean(0); P = np.concatenate([Q, (Q[-1:] - ce) * [.93, 1, .93] + ce + [0, .004, 0]]); return solid(P, bw(P.shape[:2], **{bone: 1}), tile, slot, tris, name=name, uv=uv)
def ball(c, r, tile, slot, tris, n=16, m=10, W=None, noise=0., uv=(0, 0, 1, 1), name='ball', sq=1.):
    el = np.linspace(np.pi / 2, -np.pi / 2, m); th = np.linspace(-np.pi, np.pi, n, endpoint=False); f = lambda x: np.sign(x) * np.abs(x) ** sq
    P = np.array([[[f(np.cos(e) * np.cos(t)), f(np.sin(e)), f(np.cos(e) * np.sin(t))] for t in th] for e in el]); P = P * (1 + noise * fbm(P, 9, 2)[..., None]) * np.broadcast_to(r, 3) + c; return solid(P, bw(P.shape[:2], **(W or {'head': 1})), tile, slot, tris, uv=uv, name=name)
def tangents(p):
    T = np.gradient(p, axis=0); l = np.linalg.norm(T, axis=1)
    for i in range(len(p)):                                            # doubled-back ends (cuffs, rims) keep the direction of the run
        if l[i] < 1e-6: T[i] = T[i - 1] if i else p[-1] - p[0]
        if i and T[i] @ T[i - 1] < 0: T[i] = -T[i]
    return T / (np.linalg.norm(T, axis=1, keepdims=True) + 1e-9)
def tube(pts, r, tile, slot, tris, W, n=6, uv=(0, 0, 1, 1), flat=1., name='tube'):
    """sweep along pts; r scalar or per point; W (len, NB); flat squashes the first side axis"""
    pts = np.array(pts, float); T = tangents(pts); u = np.cross(T, [0, 0, 1.]); u = np.where(np.linalg.norm(u, axis=1, keepdims=True) < .2, np.cross(T, [1., 0, 0]), u); u /= np.linalg.norm(u, axis=1, keepdims=True); w = np.cross(T, u); a = np.linspace(0, 2 * np.pi, n, endpoint=False); r = np.broadcast_to(r, len(pts))
    P = pts[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * u[:, None] * flat + np.sin(a)[None, :, None] * w[:, None]); return solid(P, np.repeat(np.asarray(W)[:, None], n, 1), tile, slot, tris, uv=uv, name=name)
def hit(T, o, d, far=.7):
    h = T.ray_cast(Vector(o + d * far), Vector(-d))[0]; return None if h is None else np.array(h)
def on_cloth(c, P, k=5):
    """what the cloth under each point hangs on, so that a strap goes where the coat goes"""
    d, i = cKDTree(c.V).query(P, k); w = 1 / (d + 2e-3) ** 2; w /= w.sum(1, keepdims=True); return (np.asarray(c.W)[i] * w[..., None]).sum(1)
def rucksack(b, coatp, tile='bag', slot=BAG, s=1.):
    J = b.J; T = bvh(coatp.V, coatp.F); y = J[B['spine_03'], 1] + .06; X = np.array([1., 0, 0]); back = min(hit(T, np.array([0, yy, 0]), -X)[0] for yy in (y - .15, y, y + .12)); c = np.array([back - .070 * s, y - .02, 0]); Wb = {'spine_03': .75, 'spine_02': .25}
    parts = [ball(c, (.088 * s, .225 * s, .150 * s), tile, slot, 330, 22, 14, Wb, .03, uv=(0, 0, 1, .7), sq=.55, name='bag'), ball(c + [-.082 * s, -.07 * s, 0], (.035 * s, .095 * s, .115 * s), tile, slot, 110, 16, 8, Wb, .02, uv=(0, .7, .6, 1), sq=.6, name='pocket')]
    for z in (.105, -.105):
        P = []
        for a in np.linspace(168, -38, 22):
            d = np.array([np.cos(np.radians(a)), np.sin(np.radians(a)), 0]); o = np.array([J[B['spine_03'], 0], y, z * s + np.sign(z) * .035 * smooth(20, -38, a)]); h = hit(T, o, d); P.append(h + d * .014 if h is not None else o + d * .13)
        P = np.array(P); P[1:-1] = (P[:-2] + P[1:-1] * 2 + P[2:]) / 4; parts.append(tube(P, .023 * s, tile, slot, 120, on_cloth(coatp, P), 6, flat=.36, uv=(.62, .72, 1, 1), name='strap'))
    return parts
def handbag(b, coatp, side=1, tile='bag', slot=BAG, size=(.14, .12, .05), drop=.0):
    J = b.J; T = bvh(coatp.V, coatp.F); hip = J[0, 1] + .05 - drop; hz = np.abs(coatp.V[(np.abs(coatp.V[:, 1] - hip) < .05) & (b.arm(coatp.W) < .3)][:, 2]).max(); c = np.array([.0, hip, side * (hz * .92 + size[2] + .012)]); sh = np.array([J[B['upperarm_l'], 0], J[B['upperarm_l'], 1] + .062, side * .115]); P = []
    for xo in (1, -1):
        a = c + [xo * size[0] * .8, size[1] * .9, -side * .02]; seg = [a + (sh - a) * t + [xo * .062 * np.sin(np.pi * t ** 1.3), 0, 0] for t in np.linspace(0, 1, 14)]      # in front of the arm and behind it
        for i, q in enumerate(seg):
            ctr = np.array([0, q[1], 0]); d = q - ctr; l = np.linalg.norm(d); d /= l + 1e-9; h = hit(T, ctr, d, .8)
            if h is not None and l < np.linalg.norm(h - ctr) + .014 < .3: seg[i] = h + d * .014
            if q[1] > J[B['upperarm_l'], 1] - .06:                     # over the shoulder: on top of the cloth, not in it
                g = hit(T, np.array([seg[i][0], J[B['spine_03'], 1], seg[i][2]]), np.array([0, 1., 0])); seg[i][1] = max(seg[i][1], g[1] + .012) if g is not None else seg[i][1]
        P += seg if xo == 1 else seg[::-1][1:]
    P = np.array(P); P[1:-1] = (P[:-2] + P[1:-1] * 2 + P[2:]) / 4; t = smooth(c[1], sh[1], P[:, 1])[:, None]; W = bw((len(P),), pelvis=.7, spine_01=.3) * (1 - t) + on_cloth(coatp, P) * t
    return [ball(c, size, tile, slot, 190, 16, 9, {'pelvis': .7, 'spine_01': .3}, .02, uv=(0, 0, 1, .7), sq=.5, name='handbag'), tube(P, .011, tile, slot, 150, W, 5, flat=.5, uv=(.62, .72, 1, 1), name='strap')]

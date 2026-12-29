"""The driver's own hands for the cab view: MakeHuman base mesh (CC0) with every finger joint, a navy jacket sleeve and a shirt cuff, plus painted skin.
   python3 tools/people_hands.py            -> game/assets/people/hands.bin.gz, hands_c.webp, hands_n.webp       (numpy, scipy, Pillow)
One arm (the left) is stored; people_hands.js mirrors it. Rest pose in metres, x forward, y up, z = their right, origin at the wrist."""
import json, gzip, os, sys, struct
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, distance_transform_edt
from scipy.spatial import cKDTree
from PIL import Image
import people_mh as M
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../game/assets/people'); SZ = 1024
BONES = ['upper', 'fore1', 'fore2', 'hand', 'mc4', 'mc5'] + [f'{f}{k}' for f in ('th', 'in', 'mi', 'ri', 'li') for k in '123']; NB = len(BONES); BI = {b: i for i, b in enumerate(BONES)}
PARENT = [-1, 0, 1, 2, 3, 3, 3, 6, 7, 3, 9, 10, 3, 12, 13, 4, 15, 16, 5, 18, 19]
SRC = {'upperarm01.L': 'upper', 'upperarm02.L': 'upper', 'lowerarm01.L': 'fore1', 'lowerarm02.L': 'fore2', 'wrist.L': 'hand', 'metacarpal1.L': 'hand', 'metacarpal2.L': 'hand', 'metacarpal3.L': 'mc4', 'metacarpal4.L': 'mc5'}
for i, f in enumerate(('th', 'in', 'mi', 'ri', 'li')):
    for k in '123': SRC[f'finger{i + 1}-{k}.L'] = f + k
unit = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rng = np.random.RandomState(7)

# ---- body, joints
v = M.morph(1, .62, .62, .5, .55, extra=(('hands/l-hand-fingers-diameter-incr', .22), ('hands/l-hand-fingers-distance-decr', .3))) if os.path.exists(M.MH + '/targets/hands/l-hand-fingers-diameter-incr.target') else M.morph(1, .62, .62, .5, .55)
P0 = M.to3(v); joint = lambda n: P0[M.gverts('joint-l-' + n)].mean(0); O = joint('hand'); P0 = P0 - O
J = np.zeros((NB, 3)); J[0], J[1], J[3] = joint('shoulder'), joint('elbow'), joint('hand'); J[2] = (J[1] + J[3]) / 2; J[4] = J[5] = joint('hand-2'); TIP = []
for i, f in enumerate(('th', 'in', 'mi', 'ri', 'li')):
    for k in range(3): J[BI[f + '1'] + k] = joint(f'finger-{i + 1}-{k + 1}')
    TIP.append(joint(f'finger-{i + 1}-4'))
TIP = np.array(TIP)
WJ = json.load(open(M.MPFB + '/rigs/standard/weights.default.json'))['weights']; W0 = np.zeros((len(P0), NB))
for n, b in SRC.items():
    for i, w in WJ[n]: W0[i, BI[b]] += w
W0 /= np.maximum(W0.sum(1, keepdims=True), 1e-9)

# ---- the skin that shows: hand and a hand's breadth of wrist
body = M.group('body'); F, FT = M.BF[body], M.BFT[body]; c = P0[F].mean(1); fd = unit(J[3] - J[1])
m = (c @ fd > -.062) & (c[:, 2] < .1) & (np.linalg.norm(c, axis=1) < .26); F, FT = F[m], FT[m]; isl = (M.BUV[FT][..., 0].min(1) > .5) & (M.BUV[FT][..., 1].max(1) < .22); F, FT = F[isl], FT[isl]

def limit(P, F, W):
    """Catmull-Clark limit points for the base cage: the smooth surface with the cage's own (good) loops"""
    n = len(P); fc = P[F].mean(1); E = {}; fe = []
    nf = np.zeros(n); S = np.zeros((n, 3)); R = np.zeros((n, 3)); np.add.at(nf, F.ravel(), 1); np.add.at(S, F.ravel(), np.repeat(fc, 4, 0))
    e = np.sort(np.concatenate([F[:, [i, (i + 1) % 4]] for i in range(4)]), 1); ue, cnt = np.unique(e, axis=0, return_counts=True); mid = P[ue].mean(1); ne = np.zeros(n); np.add.at(ne, ue.ravel(), 1); np.add.at(R, ue.ravel(), np.repeat(mid, 2, 0))
    k = np.maximum(ne, 1)[:, None]; L = (k * k * P * 1 + 4 * R + S * (k / np.maximum(nf, 1)[:, None])) / (k * (k + 5)); bnd = np.zeros(n, bool); bnd[ue[cnt == 1].ravel()] = 1; L[bnd | (nf == 0)] = P[bnd | (nf == 0)]; return L
Pl = limit(P0, F, W0); Pl = P0 + (Pl - P0) * 1.0
def vnormals(P, F):
    n = np.zeros_like(P); f = np.cross(P[F[:, 2]] - P[F[:, 0]], P[F[:, 3]] - P[F[:, 1]])
    for i in range(4): np.add.at(n, F[:, i], f)
    return unit(n)
N0 = vnormals(Pl, F); fn = unit(np.cross(Pl[F[:, 2]] - Pl[F[:, 0]], Pl[F[:, 3]] - Pl[F[:, 1]])); fc = Pl[F].mean(1)

# ---- nails: flood from the middle of the plate until the fold
edge = {}
for i, q in enumerate(F):
    for a in range(4): edge.setdefault(tuple(sorted((q[a], q[(a + 1) % 4]))), []).append(i)
# which way is dorsal: away from the palm
mcp = [J[BI[f + '1']] for f in ('in', 'mi', 'ri', 'li')]; d0 = unit(J[BI['mi1']] - J[3]); l0 = mcp[0] - mcp[3]; l0 = unit(l0 - d0 * (l0 @ d0)); p0 = np.cross(d0, l0); hw = W0[F].mean(1)
palmside = (hw[:, BI['mi2']] > .5); curl = unit(np.cross(J[BI['mi2']] - J[BI['mi1']], TIP[2] - J[BI['mi3']])); bend = np.cross(curl, d0); p0 = p0 if p0 @ bend > 0 else -p0       # fingers bend towards the palm
print('chirality', np.sign(np.linalg.det(np.array([d0, l0, p0]))), 'palm', p0.round(2), 'hand length', np.linalg.norm(TIP[2] - J[3]).round(3), 'forearm', np.linalg.norm(J[3] - J[1]).round(3))
nail = np.zeros(len(F), bool); HINGE = np.zeros((5, 3, 3)); NAILN = []
for k, f in enumerate(('th', 'in', 'mi', 'ri', 'li')):
    a, b, t = J[BI[f + '2']], J[BI[f + '3']], TIP[k]; ax = unit(t - b); L = np.linalg.norm(t - b); s = (fc - b) @ ax / L; own = hw[:, BI[f + '3']] > .5
    # dorsal of the finger tip: the direction in which small faces crowd (the nail)
    ar = np.linalg.norm(np.cross(Pl[F[:, 2]] - Pl[F[:, 0]], Pl[F[:, 3]] - Pl[F[:, 1]]), axis=1); r = fc - b - ((fc - b) @ ax)[:, None] * ax; w = own * (s > .35) / (ar + 1e-7); D = unit((unit(r) * w[:, None]).sum(0)); D = unit(D - ax * (D @ ax))
    cand = np.where(own & (s > .3) & (fn @ D > .8))[0]; tgt = b + ax * L * .72 + D * .02; seed = cand[np.argmin(np.linalg.norm(fc[cand] - tgt, axis=1))]; got = {seed}; st = [seed]
    while st:
        i = st.pop(); q = F[i]
        for a_ in range(4):
            for j in edge[tuple(sorted((q[a_], q[(a_ + 1) % 4])))]:
                if j not in got and own[j] and fn[i] @ fn[j] > .86 and fn[j] @ D > .35 and s[j] > .25: got.add(j); st.append(j)
    g = np.array(sorted(got)); nail[g] = True; nn = unit(fn[g].mean(0)); NAILN.append(nn); print(f, 'nail faces', len(g), 'span', s[g].min().round(2), s[g].max().round(2), 'dorsal', D.round(2), nn.round(2))
    for j in range(3):
        h, e = J[BI[f + '1'] + j], (J[BI[f + '1'] + j + 1] if j < 2 else TIP[k]); x = unit(e - h); dors = -p0 if (j == 0 and k) else nn if k == 0 or j == 2 else unit(nn - p0); HINGE[k, j] = unit(np.cross(x, -dors))
def relax(W, F, n, m=None):
    """soften the weights over the surface, so the skin between two bones folds instead of creasing"""
    e = np.unique(np.sort(np.concatenate([F[:, [i, (i + 1) % 4]] for i in range(4)]), 1), axis=0); deg = np.zeros(len(W)); np.add.at(deg, e.ravel(), 1); k = (.5 if m is None else .6 * m[:, None])
    for _ in range(n): a = np.zeros_like(W); np.add.at(a, e[:, 0], W[e[:, 1]]); np.add.at(a, e[:, 1], W[e[:, 0]]); W = np.where(deg[:, None] > 0, W + k * (a / np.maximum(deg, 1)[:, None] - W), W)
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)
web = (J[BI['th2']] + J[BI['in1']]) / 2; W0 = relax(W0, F, 14, smooth(.045, .018, np.linalg.norm(Pl - web, axis=1))); W0 = relax(W0, F, 1); W = W0
def plate(P, own):
    """the nails as a shape: 1 on the plate, 0 off it; with the place along (0 root .. 1 free edge) and across (-1 .. 1)"""
    m, al, ac = np.zeros(P.shape[:-1]), np.zeros(P.shape[:-1]), np.zeros(P.shape[:-1])
    for k, f in enumerate(('th', 'in', 'mi', 'ri', 'li')):
        b = BI[f + '3']; ax = unit(TIP[k] - J[b]); nn = unit(NAILN[k] - ax * (NAILN[k] @ ax)); sd = np.cross(ax, nn); g = np.unique(F[hw[:, b] > .6]); q = Pl[g] - J[b]; top = (q @ ax).max(); g = q[(q @ ax) > top - .013]; mid = (g @ sd).max() / 2 + (g @ sd).min() / 2; wd = np.ptp(g @ sd) / 2 * .74; ln = wd * 2.15
        r = P - J[b]; u = (r @ sd - mid) / wd; v = (r @ ax - (top - .0008 - ln)) / ln; d = np.minimum(np.minimum((1 - np.abs(u)) * wd, (v - .24 * u * u) * ln), (1 - .16 * u * u - v) * ln); w = smooth(-.00018, .00018, d) * (own[..., b] > .4) * ((r @ nn) > .0005); m = np.maximum(m, w); al = np.where(w > 0, v, al); ac = np.where(w > 0, u, ac)
    return m, al, ac

# ---- paint
box = M.BUV[FT].reshape(-1, 2); lo, hi = box.min(0), box.max(0); sc = (1 - 12 / SZ) / (hi - lo).max(); UV = np.stack([(M.BUV[:, 0] - lo[0]) * sc + 6 / SZ, (hi[1] - M.BUV[:, 1]) * sc + 6 / SZ], 1)
def raster(attrs):
    """barycentric fill of per-corner attributes, returns maps and the coverage mask"""
    k = attrs.shape[-1]; out = np.zeros((SZ, SZ, k)); cov = np.zeros((SZ, SZ), bool)
    for t in ((0, 1, 2), (0, 2, 3)):
        for q, a in zip(UV[FT][:, t] * SZ - .5, attrs[:, t]):
            x0, y0 = np.floor(q.min(0)).astype(int) - 1; x1, y1 = np.ceil(q.max(0)).astype(int) + 1; X, Y = np.meshgrid(np.arange(max(x0, 0), min(x1, SZ - 1) + 1), np.arange(max(y0, 0), min(y1, SZ - 1) + 1)); A = q[1] - q[0]; B = q[2] - q[0]; det = A[0] * B[1] - A[1] * B[0]
            if abs(det) < 1e-9: continue
            u = ((X - q[0, 0]) * B[1] - (Y - q[0, 1]) * B[0]) / det; w = (A[0] * (Y - q[0, 1]) - A[1] * (X - q[0, 0])) / det; e = .02; ok = (u >= -e) & (w >= -e) & (u + w <= 1 + e)
            if ok.any(): out[Y[ok], X[ok]] = a[0] + u[ok][:, None] * (a[1] - a[0]) + w[ok][:, None] * (a[2] - a[0]); cov[Y[ok], X[ok]] = True
    return out, cov
at = np.concatenate([Pl[F], N0[F], W[F], np.repeat(nail[:, None, None], 4, 1).astype(float)], -1); R, cov = raster(at)
idx = distance_transform_edt(~cov, return_distances=False, return_indices=True); R = R[idx[0], idx[1]]            # bleed past the edges of the island
pos, nor, wt = R[..., :3], unit(R[..., 3:6]), R[..., 6:6 + NB]; nl, nal, nac = plate(pos, wt)
def noise(s, seed, oct=3):
    """value noise on the surface, feature size s metres"""
    r = np.random.RandomState(seed); o = 0; a = 1; tot = 0
    for _ in range(oct):
        g = r.rand(24, 24, 24); q = (pos / s) % 23; o = o + a * map_coordinates(g, q.reshape(-1, 3).T, order=1, mode='wrap').reshape(SZ, SZ); tot += a; a *= .5; s /= 2.07
    return o / tot * 2 - 1
def cells(sp, seed, n):
    """furrow network: distance between the nearest and the second nearest of points strewn over the skin, spacing sp"""
    r = np.random.RandomState(seed); yx = np.argwhere(cov); p = pos[yx[:, 0], yx[:, 1]]; k = r.choice(len(p), min(n, len(p)), replace=False); pts = p[k]; keep = []; T = cKDTree(pts); dead = np.zeros(len(pts), bool)
    for i in range(len(pts)):
        if dead[i]: continue
        keep.append(i)
        for j in T.query_ball_point(pts[i], sp * .8): dead[j] = True
    d, _ = cKDTree(pts[keep]).query(pos.reshape(-1, 3), k=2, workers=-1); return ((d[:, 1] - d[:, 0]) / sp).reshape(SZ, SZ)
G = lambda x, s: np.exp(-(x / s) ** 2)
H = np.zeros((SZ, SZ)); red = np.zeros((SZ, SZ)); dark = np.zeros((SZ, SZ)); pn = nor @ p0; dorsal = smooth(-.15, .45, -pn); palmar = smooth(-.15, .4, pn)
n1, n2, n3 = noise(.004, 1), noise(.011, 2), noise(.03, 3)
hl, hd = (pos @ l0), (pos @ d0)
for k, f in enumerate(('th', 'in', 'mi', 'ri', 'li')):
    b = BI[f + '1']; js = [J[b], J[b + 1], J[b + 2], TIP[k]]; own = wt[..., b:b + 3].sum(-1); dn = -NAILN[k]; ps = smooth(-.2, .4, nor @ dn); ds = smooth(-.25, .35, -(nor @ dn)); wob = n1 * .0007 + n2 * .0006
    for j in range(1, 3):
        x = unit(unit(js[j + 1] - js[j]) + unit(js[j] - js[j - 1])); s = (pos - js[j]) @ x + wob; a = smooth(.35, .8, own) * smooth(.022, .010, np.linalg.norm(pos - js[j], axis=-1)); r = pos - js[j]; side = np.cross(x, dn); lat = r @ side; big = 1. if j == 1 else .6; bow = np.abs(lat) * .30
        # back of the joint: a patch of loose skin, folded across, the folds spreading round an oval
        for o, h in ((-.0048, .5), (-.0028, .8), (-.0010, 1.), (.0009, .95), (.0028, .7), (.0046, .45)): sg = np.sign(o) if abs(o) > .0015 else 0; g = G(s - o * big - sg * (bow * -.0) + sg * bow * .22, .00042) * ds * a * G(lat, .0068 * (1.2 - abs(o) * 60)); H -= .00020 * h * big * g; dark += .34 * h * big * g
        H += .00035 * big * G(s, .006) * G(lat, .006) * ds * a * (1 + .5 * n1); red += .42 * big * G(s, .008) * ds * a
        # front: one or two deep flexion creases
        for o, h in ((0, 1.), (.0022, .6)) if j == 1 else ((0, 1.),): g = G(s - o, .00045) * ps * a; H -= .00030 * h * g; dark += .4 * h * g
    x = unit(js[1] - js[0]); s = (pos - (js[0] + (js[1] - js[0]) * (.52 if k else .1))) @ x + wob; g = G(s, .0005) * ps * smooth(.3, .7, own); H -= .00028 * g; dark += .35 * g
    ax = unit(js[3] - js[2]); s = (pos - js[2]) @ ax / np.linalg.norm(js[3] - js[2]); red += .30 * smooth(.35, .95, s) * (wt[..., b + 2] > .4)
    if k:                                                                     # the knuckle itself, and the tendon running up to it
        r = pos - (js[0] - p0 * .008); q = np.linalg.norm(r, axis=-1); red += .50 * G(q, .013) * dorsal; H += .0006 * G(q, .007) * dorsal; s = r @ d0 + wob
        for o in (-.0035, -.0012, .0012, .0034): g = G(s - o, .00045) * G(r @ l0, .006) * dorsal; H -= .00011 * g; dark += .14 * g
        A, Bq = js[0] + d0 * -.008, J[3] + d0 * .022 + l0 * (1.5 - k) * .0045; u = unit(Bq - A); t = np.clip((pos - A) @ u, 0, np.linalg.norm(Bq - A)); r = pos - A - t[..., None] * u; r = r - (r @ p0)[..., None] * p0; H += .00060 * G(np.linalg.norm(r, axis=-1), .0026) * dorsal * smooth(0, .012, t) * smooth(np.linalg.norm(Bq - A), .03, t)
def curve(pts, wid, n=600):
    """distance on the back or the palm to a smooth line given in (along the hand, towards the thumb), metres"""
    p = np.array(pts, float); t = np.linspace(0, len(p) - 1, n); i = np.clip(t.astype(int), 0, len(p) - 2); f = (t - i)[:, None]; g = lambda j: p[np.clip(j, 0, len(p) - 1)]; q = .5 * (2 * g(i) + (g(i + 1) - g(i - 1)) * f + (2 * g(i - 1) - 5 * g(i) + 4 * g(i + 1) - g(i + 2)) * f ** 2 + (3 * g(i) - g(i - 1) - 3 * g(i + 1) + g(i + 2)) * f ** 3)
    d, _ = cKDTree(q).query(np.stack([hd + n2 * .0009, hl + n3 * .0012], -1).reshape(-1, 2), workers=-1); return G(d.reshape(SZ, SZ), wid)
wM = [((J[BI[f + '1']] @ d0), (J[BI[f + '1']] @ l0)) for f in ('in', 'mi', 'ri', 'li')]; mid = lambda a, b, o: ((wM[a][0] + wM[b][0]) / 2 - o, (wM[a][1] + wM[b][1]) / 2); vein = np.zeros((SZ, SZ))
for pts, h in (([mid(2, 3, .004), mid(2, 3, .022), (.045, -.012), (.02, -.010), (-.03, -.012)], 1.), ([mid(1, 2, .006), mid(1, 2, .025), (.047, -.010)], .8), ([mid(0, 1, .006), mid(0, 1, .024), (.050, .012), (.022, .017), (-.03, .020)], 1.), ([(.050, .012), (.046, .001), (.045, -.012)], .7), ([mid(0, 0, .02), (.045, .028), (.022, .017)], .55)): vein = np.maximum(vein, h * curve(pts, .0019))
hand = smooth(.3, .8, wt[..., 1:6].sum(-1) + wt[..., 9] * .5 + wt[..., 12] * .5 + wt[..., 15] * .5 + wt[..., 18] * .5) * dorsal; H += .00055 * vein * hand
for pts, h in (([(.093, .034), (.082, .012), (.072, -.012), (.055, -.030)], 1.), ([(.100, .008), (.092, -.008), (.080, -.026), (.074, -.040)], .9), ([(.090, .034), (.074, .016), (.048, .004), (.016, .004)], 1.), ([(.002, .022), (.001, 0), (.002, -.022)], .8), ([(-.006, .02), (-.0065, 0), (-.005, -.02)], .6)): g = curve(pts, .0008) * palmar; H -= .0005 * h * g; dark += .4 * h * g
sk = 1 - nl; c1, c2 = cells(.00105, 1, 260000), cells(.0021, 2, 120000); fur = np.clip(1 - c1 * 2.6, 0, 1) ** 1.5 * .55 + np.clip(1 - c2 * 3.2, 0, 1) ** 1.5; H -= .000085 * fur * sk * (.45 + .55 * dorsal); H += (-.00003 * noise(.0011, 9, 2) + .00010 * n1 + .00012 * n2) * sk
nedge = gaussian_filter(nl, 1.6); root = smooth(.75, .45, gaussian_filter(nal * nl, 2) / np.maximum(gaussian_filter(nl, 2), 1e-3)); lip = 4 * nedge * (1 - nedge); H = H * (1 - .92 * nl) + .00030 * lip * (nl < .5) * root - .00012 * nl - .00001 * np.sin(nac * 40 + n2 * 3) * nl
def grad(H):
    du, dv = np.gradient(pos, axis=1), np.gradient(pos, axis=0); lu, lv = np.linalg.norm(du, axis=-1), np.linalg.norm(dv, axis=-1); lu, lv = np.maximum(gaussian_filter(lu, 1.5), 5e-5), np.maximum(gaussian_filter(lv, 1.5), 5e-5); return np.gradient(H, axis=1) / lu, np.gradient(H, axis=0) / lv
gx, gy = grad(H); e = 1 - smooth(1.5, 0, distance_transform_edt(cov)); gx, gy = [np.clip(g, -.9, .9)[idx[0], idx[1]] * e[idx[0], idx[1]] for g in (gx, gy)]; nm = unit(np.stack([-gx, -gy, np.ones_like(gx)], -1)); Image.fromarray(np.uint8(np.round(nm * 127.5 + 127.5))).save(OUT + '/hands_n.webp', quality=88, method=6)
# colour: the photographed skin gives the tones, the shape gives the rest
sr = np.asarray(Image.open(M.MHDATA + '/skins/middleage_caucasian_male/textures/middleage_lightskinned_male_diffuse.png').convert('RGB'), float) / 255; yy, xx = np.mgrid[0:SZ, 0:SZ] / SZ; su, sv = (xx - 6 / SZ) / sc + lo[0], hi[1] - (yy - 6 / SZ) / sc; s = sr.shape[0]
ph = np.stack([map_coordinates(sr[..., i], [((1 - sv) * s - .5).ravel(), (su * s - .5).ravel()], order=1, mode='nearest').reshape(SZ, SZ) for i in range(3)], -1); ph = np.stack([gaussian_filter(np.where(cov, ph[..., i], ph[..., i][cov].mean()), 5) for i in range(3)], -1); lin = ph ** 2.2; mean = lin[cov].mean(0); lin = mean * (lin / mean) ** .55
base = np.array([.470, .262, .176]); lin = lin / lin[cov].mean(0) * base; lum = lin
red = np.clip(red + .10 * n2 + .10 * n3, -.2, 1.2)[..., None]; lin = lin * (1 + red * np.array([.05, -.27, -.29])); pal = palmar[..., None] * sk[..., None]; lin = lin * (1 + pal * np.array([.10, .02, .04]))
lin = lin * (1 - np.clip(dark, 0, 1)[..., None] * np.array([.40, .58, .62]) * sk[..., None]); lin = lin * (1 - (vein * hand)[..., None] * np.array([.24, .11, .05])); lin = lin * (1 - (.10 * fur * sk)[..., None] * np.array([.7, 1, 1])) * (1 + (.07 * n1 + .08 * n2)[..., None])
fr = cells(.006, 5, 9000); spots = np.clip(noise(.0016, 11, 1) - .55, 0, 1) * 1.6 * dorsal * smooth(-.2, .5, n3); lin = lin * (1 - spots[..., None] * np.array([.22, .34, .42]))
c0 = np.array([.50, .275, .215]) * (1 + .12 * (G(nac, .5) - .5))[..., None]; lun = smooth(.24, .16, nal + nac ** 2 * .10)[..., None]; c0 = c0 * (1 - lun * .5) + np.array([.60, .42, .35]) * lun * .5; fe = smooth(.90, .94, nal + nac ** 2 * .10)[..., None]; c0 = c0 * (1 - fe) + np.array([.62, .52, .42]) * fe; lin = lin * (1 - nl[..., None]) + c0 * nl[..., None]
lin = lin * (1 - (.30 * lip)[..., None] * np.array([.6, 1, 1])); rgb = np.clip(lin, 0, 1) ** (1 / 2.2); rgb = rgb[idx[0], idx[1]]; Image.fromarray(np.uint8(np.round(rgb * 255))).save(OUT + '/hands_c.webp', quality=88, method=6)

# ---- mesh with split seams
key = {}; V, U_, S_ = [], [], []; Q = []
for q, t in zip(F, FT):
    r = []
    for a, b in zip(q, t):
        if (a, b) not in key: key[a, b] = len(V); V.append(a); U_.append(b)
        r.append(key[a, b])
    Q.append(r)
V, Q = np.array(V), np.array(Q); T = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); T = T[(T[:, 0] != T[:, 2])]; mP, mN, mW, mU = Pl[V], N0[V], W0[V], UV[np.array(U_)]; mM = np.round(plate(mP, mW)[0]); mC = np.ones((len(V), 3))
# keep triangle fans facing out
f = np.cross(mP[T[:, 1]] - mP[T[:, 0]], mP[T[:, 2]] - mP[T[:, 0]]); T = T if (f * mN[T[:, 0]]).sum() > 0 else T[:, ::-1]
parts = [(mP, mN, mW, mU, mM, mC, T)]
# the cage's hand patch stops at the wrist: carry the open edge on into the cuff
be = [(a, b) for q in F for a, b in zip(q, np.roll(q, -1)) if len(edge[tuple(sorted((a, b)))]) == 1 and (Pl[a] @ fd) < .02 and (Pl[b] @ fd) < .02 and a != b]; ids = sorted({i for e_ in be for i in e_}); k = {i: n for n, i in enumerate(ids)}; A = Pl[ids]; ctr = J[3] + fd * (A @ fd).mean()
first = {}; [first.setdefault(a, j) for j, a in enumerate(V)]; ring = lambda dx, sc_: ctr + (A - ctr - ((A - ctr) @ fd)[:, None] * fd) * sc_ - fd * dx; out_ = unit(A - ctr - ((A - ctr) @ fd)[:, None] * fd); RP = [A, ring(.014, 1.0), ring(.030, 1.02)]; n_ = len(ids); wr = [W0[ids], np.tile(np.eye(NB)[3] * .5 + np.eye(NB)[2] * .5, (n_, 1)), np.tile(np.eye(NB)[2], (n_, 1))]
wt_ = np.concatenate([[(k[a] + r * n_, k[b] + r * n_, k[b] + (r + 1) * n_), (k[a] + r * n_, k[b] + (r + 1) * n_, k[a] + (r + 1) * n_)] for r in range(2) for a, b in be]); X_ = np.concatenate(RP); N_ = np.concatenate([N0[ids], out_, out_]); f = np.cross(X_[wt_[:, 1]] - X_[wt_[:, 0]], X_[wt_[:, 2]] - X_[wt_[:, 0]]); wt_ = wt_ if (f * N_[wt_[:, 0]]).sum() > 0 else wt_[:, ::-1]
parts.append((X_, N_, np.concatenate(wr), np.tile(UV[[U_[first[i]] for i in ids]], (3, 1)), np.zeros(len(X_)), np.ones((len(X_), 3)), wt_)); print('wrist edge', n_)
# ---- cloth: jacket sleeve from the shoulder to the wrist, hem turned in, shirt cuff showing
def tube(cs, rad, w, col, mat, seg=22, oval=None, fold=None):
    cs = np.array(cs); n = len(cs); t = np.gradient(cs, axis=0); t = unit(t); a = l0 - t * (t @ l0)[:, None]; a = unit(a); b = np.cross(t, a); th = np.linspace(0, 2 * np.pi, seg + 1); ro = np.ones((n, 2)) if oval is None else np.array(oval); r = np.array(rad)[:, None] * np.ones(seg + 1); r = r if fold is None else r + fold(np.arange(n)[:, None], th[None])
    X = cs[:, None] + a[:, None] * (np.cos(th) * r * ro[:, :1])[..., None] + b[:, None] * (np.sin(th) * r * ro[:, 1:])[..., None]; Nn = np.cross(np.gradient(X, axis=0), np.gradient(X, axis=1)); Nn[:, 0] = Nn[:, -1] = unit(Nn[:, 1]) + unit(Nn[:, -2]); Nn = unit(Nn); s = np.sign((Nn * (X - cs[:, None])).sum()); Nn *= s
    I = np.arange(n * (seg + 1)).reshape(n, seg + 1); T = np.concatenate([np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:]], -1).reshape(-1, 3), np.stack([I[:-1, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 3)]); X_, N_ = X.reshape(-1, 3), Nn.reshape(-1, 3); f = np.cross(X_[T[:, 1]] - X_[T[:, 0]], X_[T[:, 2]] - X_[T[:, 0]]); T = T if (f * N_[T[:, 0]]).sum() > 0 else T[:, ::-1]
    al = np.r_[0, np.cumsum(np.linalg.norm(np.diff(cs, axis=0), axis=1))]; U = np.stack(np.broadcast_arrays(th[None] / (2 * np.pi), al[:, None]), -1).reshape(-1, 2); return X_, N_, np.repeat(np.array(w), seg + 1, 0), U, np.full(len(X_), mat), np.repeat(np.broadcast_to(np.array(col, float), (n, 3)), seg + 1, 0), T
def weights(x, up=None):
    """x: metres before the wrist (positive towards the elbow); up: metres above the elbow"""
    w = np.zeros(NB); L = np.linalg.norm(J[1] - J[3])
    if up is not None: k = .5 + .5 * np.clip(up / .05, 0, 1); w[0] = k; w[1] = 1 - k; return w
    q = smooth(.02, L * .92, x); w[1] = q; w[2] = 1 - q; k = smooth(L - .05, L, x) * .5; w *= 1 - k; w[0] += k; h = smooth(.022, .0, x) * .45; w *= 1 - h; w[3] += h; return w
UPS = (.03, .07, .13, .19, .225, .243, .247); LF = np.linalg.norm(J[1] - J[3]); ud = unit(J[0] - J[1]); xs = [.019, .0135, .013, .016, .022, .027, .036, .050, .064, .079, .095, .112, .132, .155, .180, .207, LF - .02]; rs = [.0385, .0410, .0425, .0432, .0430, .0418, .0428, .0436, .0440, .0446, .0454, .0464, .0476, .0492, .0505, .0518, .0535]
cs = [J[3] - fd * x for x in xs] + [J[1] - fd * .004 + ud * .004] + [J[1] + ud * u for u in UPS]; rs = rs + [.0550, .055, .056, .058, .060, .05, .025, .002]; ws = [weights(x) for x in xs] + [weights(LF)] + [weights(0, u) for u in UPS]
def fold(i, th):
    xx = np.array(xs + [LF] + [LF + u for u in UPS])[i]; k = smooth(.028, .07, xx); r = 0
    for f_, p_, a_, g_ in ((58, 1, .0022, .4), (91, 2, .0016, 1.9), (37, 1, .0026, 3.6), (140, 1, .0010, 5.0)): z = np.sin(xx * f_ + p_ * th + g_ + 1.1 * np.sin(2 * th + xx * 21)); r = r + a_ * (1 - np.abs(z) * 2) * -1
    return r * k + .0006 * np.sin(3 * th + 1) * (1 - k)
ov = [(1.0, .84)] * 5 + [(1.0, .86)] * 3 + [(1, .88 + .012 * i) for i in range(9)] + [(1, 1)] * 8
navy = np.array([.034, .039, .053]); shirt = np.array([.50, .57, .66]); parts.append(tube(cs, rs, ws, navy, 2, 22, ov, fold))
xc = [.012, .0045, .0025, .0045, .014, .030]; rc = [.0305, .0318, .0330, .0346, .0350, .0340]; parts.append(tube([J[3] - fd * x for x in xc], rc, [weights(x) for x in xc], shirt, 3, 20, [(1.0, .82)] * 6, None))
# ---- write
cat = [np.concatenate([p[i] for p in parts]) for i in range(6)]; off = np.cumsum([0] + [len(p[0]) for p in parts]); T = np.concatenate([p[6] + o for p, o in zip(parts, off)]); Pp, Nn, Ww, Uu, Mm, Cc = cat
for i in np.where(np.linalg.norm(Nn, axis=1) < .5)[0]: q = np.unique(T[(T == i).any(1)]); Nn[i] = unit(Nn[q[q != i]].sum(0))          # where a normal cancels out, take the neighbours': without one the shader makes invalid pixels
si = np.argsort(-Ww, 1)[:, :4]; sw = np.take_along_axis(Ww, si, 1); sw /= sw.sum(1, keepdims=True); sw = np.round(sw * 255); sw[:, 0] += 255 - sw.sum(1); si[sw == 0] = 0
blobs = dict(p=np.round(Pp * 40000).astype('<i2'), n=np.round(Nn * 127).astype('i1'), uv=np.round(np.clip(Uu, 0, 1) * 65535).astype('<u2'), si=si.astype('u1'), sw=sw.astype('u1'), m=Mm.astype('u1'), c=np.round(np.sqrt(np.clip(Cc, 0, 1)) * 255).astype('u1'), ix=T.astype('<u2'))
H_ = dict(bones=BONES, par=PARENT, J=J.round(5).tolist(), tip=TIP.round(5).tolist(), hinge=HINGE.round(4).tolist(), nail=np.array(NAILN).round(4).tolist(), d=d0.round(5).tolist(), l=l0.round(5).tolist(), p=p0.round(5).tolist(), nv=len(Pp), ni=T.size, skin=int(off[1]), at={}); o = 0; out = []
for k in ('p', 'uv', 'ix', 'n', 'si', 'sw', 'm', 'c'): b = blobs[k].tobytes(); H_['at'][k] = o; o += len(b); out.append(b)
def write():
    h = json.dumps(H_, separators=(',', ':')).encode(); h += b' ' * (-(4 + len(h)) % 4); open(OUT + '/hands.bin.gz', 'wb').write(gzip.compress(struct.pack('<I', len(h)) + h + b''.join(out), 9, mtime=0))
write()
# the game's own solver works out the grip for the bus's wheel, so that no player's phone has to (needs node)
import subprocess
A_ = json.load(open(OUT + '/../bus/bus.json'))['anchors']; ROOT = os.path.abspath(OUT + '/../../..')
JS = '''import fs from 'fs'; import zlib from 'zlib'; import { pathToFileURL } from 'url'; const { Hands } = await import(pathToFileURL(process.argv[1] + '/game/actors/people_hands.js').href); const b = zlib.gunzipSync(fs.readFileSync(process.argv[1] + '/game/assets/people/hands.bin.gz')), h = new Hands();
h.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); h.setWheel(+process.argv[2], +process.argv[3]); console.log(JSON.stringify({ tab: Array.from(h.tab, v => Math.round(v * 1e4)), sh: Array.from({ length: h.H.nv }, (_, i) => h.shade[2 * i]), info: h.info }));'''
tilt, R_ = np.radians(A_['wheelTilt']), A_['wheelRadius']; g = json.loads(subprocess.run(['node', '--input-type=module', '-e', JS, ROOT, repr(float(tilt)), repr(R_)], capture_output=True, text=True, check=True, cwd=ROOT).stdout)
for q in g['info'][::3]: print('at %4d: wrist bent %4.1f in all (back %5.1f, sideways %5.1f), forearm turned %4.0f, rim across palm %3.0f' % tuple(q[k] for k in ('t', 'bend', 'ext', 'dev', 'pron', 'slant')))
H_['grip'] = dict(tilt=float(tilt), R=R_, tab=g['tab']); H_['at']['sh'] = o; out.append(bytes(g['sh'])); write()
print('verts', len(Pp), 'tris', len(T), 'hand', len(parts[0][6]), {f: os.path.getsize(f'{OUT}/{f}') for f in ('hands.bin.gz', 'hands_c.webp', 'hands_n.webp')})

"""Bakes the vehicle fleet for game/actors/cars.js -> game/assets/cars/cars.bin.gz (+ plates.webp by tools/cars_plates.py).
   python tools/cars_model.py [kind ...] [--fast]     needs numpy scipy scikit-image meshoptimizer trimesh embreex
All shapes are original and brand-free: no scanned or downloaded geometry."""
import sys, os, json, gzip, time, pickle, hashlib
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cars_lib import *
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); FAST = '--fast' in sys.argv

# name: (sRGB, paint mask, roughness, metalness)
MATS = {
 'paint': ((255, 255, 255), 1, .5, 0), 'black': ((14, 14, 15), 0, .12, 0), 'plastic': ((30, 31, 32), 0, .62, 0), 'under': ((12, 12, 12), 0, .95, 0), 'groove': ((6, 6, 6), 0, .8, 0),
 'chrome': ((205, 207, 210), 0, .14, 1), 'alloy': ((170, 172, 175), 0, .3, 1), 'alloyd': ((52, 53, 56), 0, .3, .9), 'steel': ((120, 122, 125), 0, .45, .9), 'disc': ((120, 116, 112), 0, .35, 1), 'tyre': ((40, 40, 41), 0, .88, 0),
 'lampin': ((92, 95, 100), 0, .28, .85), 'lens': ((225, 232, 240), 0, .06, .6), 'drl': ((226, 232, 238), 0, .25, 0), 'red': ((120, 6, 9), 0, .1, 0), 'redin': ((190, 14, 18), 0, .2, 0), 'amber': ((225, 120, 30), 0, .2, 0), 'white': ((228, 229, 228), 0, .35, 0), 'clearl': ((200, 204, 206), 0, .12, .2),
 'cloth': ((36, 37, 40), 0, .9, 0), 'trim': ((26, 27, 29), 0, .75, 0), 'liner': ((120, 118, 112), 0, .95, 0), 'dash': ((22, 22, 24), 0, .7, 0),
 'skin': ((190, 146, 120), 0, .6, 0), 'jacket': ((44, 52, 68), 0, .9, 0), 'hair': ((46, 34, 26), 0, .8, 0),
 'black2': ((20, 20, 21), 0, .4, 0), 'teal': ((20, 150, 140), 0, .45, 0), 'navy': ((24, 32, 52), 0, .9, 0), 'coat': ((112, 40, 44), 0, .9, 0), 'cage': ((168, 172, 176), 0, .4, .9), 'mud': ((92, 74, 54), 0, .98, 0), 'gum': ((150, 104, 66), 0, .8, 0), 'yellow': ((236, 178, 24), 0, .45, 0),
 'plate': ((255, 255, 255), 0, .4, 0), 'body2': ((226, 227, 226), 0, .45, 0), 'timber': ((128, 104, 78), 0, .9, 0), 'cream': ((225, 219, 200), 0, .4, 0), 'orange': ((235, 110, 25), 0, .4, 0), 'hivis': ((214, 240, 40), 0, .8, 0), 'denim': ((42, 52, 74), 0, .95, 0), 'helmet': ((228, 230, 232), 0, .25, 0),
}
# emissive channels, matched in actors/cars.js
E_ = {'none': 0, 'drl': 1, 'head': 2, 'tail': 3, 'brake': 4, 'indL': 5, 'indR': 6, 'rev': 7, 'plate': 8, 'sign': 9, 'cabin': 10}
PART = {'body': 0, 'front': 1, 'rear': 2, 'driver': 3, 'thighL': 4, 'thighR': 5, 'shinL': 6, 'shinR': 7, 'crank': 8}

class Model:
    def __init__(s, name): s.name = name; s.L = {}; s.meta = {}
    def add(s, layer, V, N, F, mat, emis=0, part=0, pivot=(0, 0), uv=None, ao=None, col=None, rough=None, flat=None):
        if len(F) == 0: return
        c, pm, ro, me = MATS[mat]; n = len(V); c = c if col is None else col; ro = ro if rough is None else rough
        s.L.setdefault(layer, []).append(dict(V=np.asarray(V, float), N=norm(np.asarray(N, float)), F=np.asarray(F), C=np.tile(c, (n, 1)).astype(np.uint8), M=np.tile([pm * 255, ro * 255, me * 255, E_[emis] if isinstance(emis, str) else emis], (n, 1)).astype(np.uint8),
            P=np.tile([PART[part] if isinstance(part, str) else part, pivot[0], pivot[1]], (n, 1)).astype(float), U=np.zeros((n, 2)) if uv is None else np.asarray(uv, float), A=np.ones(n) if ao is None else ao, flat=flat))
    def mirror(s, layer, V, N, F, mat, emis=0, emis2=None, **k):
        s.add(layer, V, N, F, mat, emis, **k); m = np.array([1, -1, 1]); s.add(layer, V * m, N * m, F[:, ::-1], mat, emis if emis2 is None else emis2, **k)
    def solid(s, layer, V, F, mat, angle=35, mirror=False, **k):
        V, N, F = smooth_normals(V, F, angle); (s.mirror if mirror else s.add)(layer, V, N, F, mat, **k)
    def merged(s, layer):
        P = s.L.get(layer)
        if not P: return None
        o = {k: np.concatenate([p[k] for p in P]) for k in 'VNCMPUA'}; n = 0; F = []
        for p in P: F.append(p['F'] + n); n += len(p['V'])
        o['F'] = np.concatenate(F); return o

# ---------- wheels, axis y, outward +y
def wheel(style, R, W, lod=0):
    """list of (V, F, mat, crease)"""
    n = [24, 12, 8][lod]; h = W / 2; rr = R * {'steel': .60, 'van': .60, 'truck': .56}.get(style, .685); o = []
    if lod == 2: return [(*lathe([(-h, R * .5), (-h, R), (h, R), (h, rr)], n), 'tyre', 40), (*lathe([(h * .9, rr), (h * .8, 0)], n), 'steel', 40)]
    tp = [(-h * .98, R * .8), (-h * .8, R * .985), (h * .8, R * .985), (h, R * .9), (h * 1.02, R * .8), (h * .93, rr + .006)] if lod == 0 else [(-h, R * .75), (-h * .8, R), (h * .8, R), (h, R * .85), (h * .92, rr)]
    o.append((*lathe(tp, n), 'tyre', 50))
    al = {'steel': 'steel', 'van': 'steel', 'truck': 'steel', 'dark': 'alloyd'}.get(style, 'alloy')
    if lod == 1:
        o.append((*lathe([(h * .93, rr), (h * .8, rr * .9)], n), al, 40)); o.append((*lathe([(h * .3, rr * .92), (h * .3, 0)], n), 'under', 40))
        V, F = lathe([(h * .72, rr * .86), (h * .78, 0)], 10); o.append((V, F[::2] if style not in ('steel', 'van', 'truck') else F, al, 40)); return o
    o.append((*lathe([(h * .93, rr + .006), (h * .98, rr), (h * .9, rr * .955), (h * .55, rr * .93), (-h * .5, rr * .92)], n), al, 28))
    o.append((*lathe([(-h * .1, rr * .93), (-h * .1, 0)], 16), 'under', 40))
    if style in ('steel', 'van', 'truck'):
        d = .9 if style != 'truck' else .3
        o.append((*lathe([(h * .6, rr * .94), (h * .62, rr * .8), (h * d, rr * .55), (h * d, rr * .34), (h * (d + .12), rr * .28), (h * (d + .16), 0)], 24), al, 30))
        if style != 'truck':                                          # wheel trim cut-outs
            for i in range(9):
                a = i / 9 * 2 * np.pi; c, s_ = np.cos(a), np.sin(a); q = np.array([(-.022, .84), (.022, .84), (.016, .68), (-.016, .68)]); y = h * .81
                V = np.array([[c * u * rr - s_ * t, (h * .64 if u > .8 else h * .80) + .003, s_ * u * rr + c * t] for t, u in q]); o.append((V, np.array([[0, 1, 2], [0, 2, 3]])[:, ::-1], 'under', 40))
        else:
            for i in range(10):
                a = i / 10 * 2 * np.pi; V, F = lathe([(h * .3, .016), (h * .3 + .03, .016), (h * .3 + .03, 0)], 6); V[:, 0] += np.cos(a) * rr * .45; V[:, 2] += np.sin(a) * rr * .45; o.append((V, F, 'steel', 40))
        return o
    o.append((*lathe([(h * .15, rr * .74), (h * .15, rr * .34)], 20), 'disc', 40))
    N = {'five': 5, 'twin': 5, 'multi': 10, 'dark': 5, 'turbine': 7}[style]
    def spoke(a0, a1, w0, w1, top, drop=.032, twist=0.):              # from hub to rim, flat face with sloped flanks
        rs = np.array([.17, .55, .965]) * rr; P = []; 
        for i, r in enumerate(rs):
            t = i / 2; a = a0 + (a1 - a0) * t + twist * t; w = w0 * (1 - t) + w1 * t; y = top(t); c, s_ = np.cos(a), np.sin(a)
            for k, dy, m in ((-1, -drop, 1.35), (-1, 0, 1), (1, 0, 1), (1, -drop, 1.35)): e = k * w / 2 * m; P.append([c * r - s_ * e, y + dy, s_ * r + c * e])
        F = []
        for i in range(2):
            for j in range(3): a = i * 4 + j; F += [(a, a + 1, a + 4), (a + 1, a + 5, a + 4)]
        return np.array(P), np.array(F)
    prof = lambda t: h * (.62 + .30 * t ** 1.5)
    for i in range(N):
        a = i / N * 2 * np.pi + np.pi / 2
        if style == 'twin' or style == 'dark':
            for q in (-1, 1): V, F = spoke(a + q * .10, a + q * .20, .030, .026, prof); o.append((V, F, al, 25))
        elif style == 'multi': V, F = spoke(a, a, .026, .022, prof); o.append((V, F, al, 25))
        elif style == 'turbine': V, F = spoke(a, a + .22, .05, .055, prof); o.append((V, F, al, 25))
        else: V, F = spoke(a, a, .062, .052, prof); o.append((V, F, al, 25))
    o.append((*lathe([(h * .58, rr * .24), (h * .66, rr * .2), (h * .68, rr * .12), (h * .68, 0)], 14), al, 30)); return o

# ---------- people and seats (seen through tinted glass)
_cache = {}
def capsule(P, a, b, r0, r1):
    a, b = np.array(a, float), np.array(b, float); d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - t[:, None] * d, axis=1) - (r0 + (r1 - r0) * t)
def rbox(P, c, h, r): q = np.abs(P - np.array(c)) - np.array(h) + r; return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
def blob(key, f, lo, hi, h, target):
    k = (key, target)
    if k not in _cache:
        g = lambda x, y, z: f(np.stack([x, y, z], 1)); V, F = mesh_sdf(g, lo, hi, h); N = norm(grad(g, V)); F = simplify(V, N, F, target, .05, .15); V, F, N = compact(V, F, N); _cache[k] = (V, N, F)
    return _cache[k]
def seat():                                                          # origin: hip point on the cushion, x forward
    f = lambda P: smin(smin(rbox(P, (.12, 0, -.02), (.27, .24, .09), .06), rbox(P @ np.array([[.97, 0, -.24], [0, 1, 0], [.24, 0, .97]]).T.T, (-.19, 0, .30), (.07, .23, .34), .06), .05), rbox(P, (-.30, 0, .74), (.05, .13, .09), .045), .03)
    return blob('seat', f, (-.6, -.35, -.2), (.5, .35, .95), .03, 110)
def driver():
    return [((v * .93, n, f), m) for (v, n, f), m in driver_()]
def driver_():
    def body(P): return smin(smin(rbox(P, (-.08, 0, .30), (.12, .19, .28), .11), capsule(P, (-.05, .17, .48), (.18, .21, .22), .055, .045), .05), smin(capsule(P, (-.05, -.17, .48), (.18, -.21, .22), .055, .045), capsule(P, (.18, .21, .22), (.40, .12, .32), .045, .035), .04), .05)
    def body2(P): return smin(smin(body(P), capsule(P, (.18, -.21, .22), (.40, -.12, .32), .045, .035), .04), smin(capsule(P, (0, .1, .06), (.42, .13, .12), .09, .07), capsule(P, (0, -.1, .06), (.42, -.13, .12), .09, .07), .03), .05)
    head = lambda P: smin(np.linalg.norm((P - np.array([-.03, 0, .74])) / np.array([.105, .08, .125]), axis=1) * .1 - .1, capsule(P, (-.06, 0, .55), (-.04, 0, .68), .055, .05), .04)
    hair = lambda P: np.maximum(np.linalg.norm((P - np.array([-.042, 0, .76])) / np.array([.112, .09, .125]), axis=1) * .1 - .1, np.maximum(P[:, 0] - .045 - (P[:, 2] - .8) * .5, .70 - P[:, 2]))
    return [(blob('drv', body2, (-.4, -.4, -.1), (.6, .4, .65), .03, 200), 'jacket'), (blob('drvh', head, (-.2, -.15, .5), (.15, .15, .92), .015, 90), 'skin'), (blob('drvr', hair, (-.2, -.15, .62), (.15, .15, .95), .015, 60), 'hair')]

# ---------- the car body
class Body:
    def __init__(b, p):
        b.p = p; L, W = p['L'], p['W']; b.L = L; b.hw = W / 2; C = lambda k, d=None, sig=.05: Curve(p.get(k, d), sig)
        b.sw = [p['fo'], p['fo'] + p['wb']]; b.R = p['R']; b.Ra = p.get('Ra', p['R'] + .045)
        b.plan = C('plan', [(0, -.09), (.45, -.03), (1., -.005), (1.6, 0), (L - 1.3, 0), (L - .6, -.02), (L, -.09)], .15)
        b.sec = C('sec', [(.12, -.10), (.2, -.055), (.32, -.018), (.48, 0), (.62, 0), (.78, -.012), (.92, -.035), (1.05, -.07)], .03)
        b.zt = C('top', None, p.get('topsig', .05)); b.zb = C('bot', [(0, .24), (.35, .19), (1, .17), (L - 1, .17), (L - .3, .22), (L, .30)], .08)
        b.xf = C('front', None, .025); b.xr = C('rear', None, .03); b.ws = C('ws', None, .04); b.rs = C('rs', None, .04); b.roof = C('roof', None, .10); b.belt = C('belt', None, .08)
        b.gin = C('ghin', [(0, .055)], .1); b.tum = p.get('tum', .13); b.bulge = p.get('bulge', .035); b.gplan = C('gplan', [(1, 0), (L - 1, 0)], .2)
        b.ztop = max(v for _, v in p['roof']); b.zbelt = p.get('zbelt', np.mean([v for _, v in p['belt']])); b.rec = p.get('recess', [])
    def us(b, x, m, z): s = b.L / 2 - x; return m + np.maximum(0, s - b.xf(z)), m + np.maximum(0, (b.L - b.xr(z)) - s)
    def lines(b, x, m, z):
        p = b.p; s = b.L / 2 - x; hw = b.hw + b.plan(s); w = hw + b.sec(z)
        for c in p.get('crease', []):                                  # character lines: scooped below (d>0) or above (d<0) a line z0 + k s
            zc = c['z'] + c.get('k', 0) * s + c.get('c', 0) * (s - b.L / 2) ** 2; t = (zc - z) * np.sign(c['d']); win = ss((s - c.get('a', .8)) / c.get('fa', .5)) * ss((c.get('b', b.L - .4) - s) / c.get('fb', .5))
            w = w - np.abs(c['d']) * win * np.exp(-np.maximum(t, 0) / c.get('w', .09)) * ss(t / .016 + .15)
        for sw in b.sw:
            r = np.hypot(s - sw, z - b.R); fl = p.get('flare', .018); w = w + fl * ss(1 - (r - b.Ra) / p.get('flw', .16)) * ss((1.0 * b.R * 2 + .25 - z) / .2) - p.get('lip', .006) * ss(1 - (r - b.Ra) / .022)
        return s, w, hw
    def side_w(b, x, z): return b.lines(x, 0, z)[1]
    def __call__(b, x, m, z, holes=True):
        p = b.p; m = np.abs(m); s, w, hw = b.lines(x, m, z); mn = m / b.hw
        fs = m - w; ff = b.xf(z) + p.get('cf', .20) * mn ** p.get('pf', 2.6) - s; fr = s - (b.L - b.xr(z) - p.get('cr', .10) * mn ** p.get('pr', 3))
        top = b.zt(s) - p.get('crown', .045) * mn ** 2 * ss((p.get('cowl', 1.2) + .4 - s) / .5)
        for c in p.get('hood', []): e = c['m'] + c.get('k', 0) * (s - .3); top = top + c['d'] * ss((e - m) / c.get('w', .05) + .5) * ss((s - c.get('a', .15)) / .3) * ss((p['cowl'] + .1 - s) / .2)
        kt = np.interp(s, [p['cowl'] - .1, p['cowl'] + .5], [p.get('kh', .16), p.get('ks', .05)]); low = smax(fs, z - top, kt)
        low = smax(low, smax(ff, z - top, p.get('knose', .10)), p.get('kc', .30)); low = smax(low, fr, p.get('krc', .20)); low = smax(low, b.zb(s) - z, .05)
        g = b.gw(s, z); fg = m - g; fw = b.ws(z) + p.get('cw', .22) * m * m - s; fq = s - (b.rs(z) - p.get('crw', .16) * m * m); rf = z - (b.roof(s) - p.get('croof', .05) * mn ** 2 * 1.3)
        gh = smax(fg, fw, p.get('ka', .13)); gh = smax(gh, fq, p.get('kd', .16)); gh = smax(gh, rf, p.get('kr', .13)); gh = smax(gh, (b.belt(s) - .22) - z, .02); f = smin(low, gh, p.get('ku', .035))
        u, v = None, None
        for r in b.rec:
            if u is None: u, v = b.us(x, m, z)
            q = {'front': u, 'rear': v, 'side': s}[r['on']]; d = poly_sd(r['poly'], q, z, r.get('r', .02)); far = {'front': s > b.L * .4, 'rear': s < b.L * .6, 'side': m < b.hw * .6}[r['on']]; f = f + r['d'] * ss(-d / r.get('soft', .02)) * ~far
        if holes:
            for sw in b.sw: r = np.hypot(s - sw, z - b.R); f = np.maximum(f, np.minimum(b.Ra - r, m - (b.hw - .30)) * 1.)
        return f
    def gw(b, s, z): t = (z - b.belt(s)) / (b.ztop - b.zbelt); tc = np.maximum(t, -.3); return b.hw + b.plan(s) - b.gin(s) + b.gplan(s) - b.tum * tc - b.bulge * tc * np.abs(tc)
    # window regions, negative inside
    def dlo(b, x, m, z):
        p = b.p; s = b.L / 2 - x; d = p['dlo']; e = smax(b.belt(s) + d.get('lo', .015) - z, z - (b.roof(s) - d['top']), .04)
        e = smax(e, b.ws(z) + d['a'] - s, d.get('ra', .03)); e = smax(e, s - (Curve(d['c'], .02)(z) if isinstance(d['c'], list) else b.rs(z) - d['c']), d.get('rc', .10)); return np.maximum(e, .35 - m)
    def wsd(b, x, m, z, off=0.):
        p = b.p; s = b.L / 2 - x; e = smax(m - (b.gw(s, z) - p.get('wsa', .075)), z - (p['wstop'] - .10 * m * m), .05); e = smax(e, p['wsbot'] + .03 * m - z, .05); return np.maximum(e, s - (b.ws(z) + p.get('cw', .22) * m * m + .16)) + off
    def rsd(b, x, m, z, off=0.):
        p = b.p; s = b.L / 2 - x; e = smax(m - (b.gw(s, z) - p.get('rsa', .12)), z - p['rstop'], .06); e = smax(e, p['rsbot'] - z, .07); return np.maximum(e, (np.minimum(b.rs(z), b.L - b.xr(z)) - .25) - s) + off

def car(name, p):
    t0 = time.time(); M = Model(name); b = Body(p); L, hw = b.L, b.hw; H = b.ztop; h = p.get('h', .013) * (1.6 if FAST else 1); X = lambda s: L / 2 - s
    f = lambda x, y, z: b(x, y, z)
    V, F = mesh_sdf(f, (-L / 2 - .06, 0, .05), (L / 2 + .06, hw + .10, H + .06), h, True)
    fr = lambda poly, r=.01: (lambda V: np.where(V[:, 0] > 0, poly_sd(poly, b.us(*V.T)[0], V[:, 2], r), 1.))
    rr = lambda poly, r=.01: (lambda V: np.where(V[:, 0] < 0, poly_sd(poly, b.us(*V.T)[1], V[:, 2], r), 1.))
    sd = lambda poly, r=.01: (lambda V: np.where(V[:, 1] > hw * .55, poly_sd(poly, L / 2 - V[:, 0], V[:, 2], r), 1.))
    arch = lambda e: (lambda V: np.where(V[:, 1] > hw - .32, np.minimum.reduce([np.hypot(L / 2 - V[:, 0] - sw, V[:, 2] - b.R) for sw in b.sw]) - (b.Ra + e), 1.))
    R = []                                                            # (name, d(V), material) first match wins
    R.append(('arch', arch(.004), 'under')); R.append(('belly', lambda V: V[:, 2] - (b.zb(L / 2 - V[:, 0]) + .022), 'under'))
    hasr = p.get('rear_glass', True)
    if 'dlo' in p:
        cuts = p['dlo'].get('panes'); R.append(('side', lambda V: b.dlo(*V.T), 'GLASS'))
        t = p['dlo'].get('frame', .022); R.append(('sideframe', lambda V: b.dlo(*V.T) - t, p['dlo'].get('framemat', 'black')))
    R.append(('ws', lambda V: b.wsd(*V.T, .045), 'GLASS')); R.append(('wsf', lambda V: b.wsd(*V.T), 'black'))
    if hasr: R.append(('rs', lambda V: b.rsd(*V.T, .045), 'GLASS')); R.append(('rsf', lambda V: b.rsd(*V.T), 'black'))
    for nm, on, poly, r, mat in p.get('zones', []): R.append((nm, {'front': fr, 'rear': rr, 'side': sd}[on](poly, r), mat))
    if p.get('clad'): R.append(('cladarch', arch(p['clad'][0]), 'plastic')); R.append(('cladsill', lambda V: V[:, 2] - p['clad'][1], 'plastic'))
    for r in R: V, F = split(V, F, r[1], h)
    c = V[F].mean(1); lab = np.full(len(F), len(R)); 
    for i in range(len(R) - 1, -1, -1): lab[R[i][1](c) < 0] = i
    mats = [r[2] for r in R] + ['paint']; names = [r[0] for r in R] + ['paint']
    N = norm(grad(f, V)); N[V[:, 1] == 0, 1] = 0; N = norm(N)
    # separate vertices per region, simplify everything together
    key = F + lab[:, None] * len(V); uq, inv = np.unique(key, return_inverse=True); vi = uq % len(V); la = uq // len(V); V2, N2, F2 = V[vi], N[vi], inv.reshape(F.shape)
    def lod(target, err, wn): return simplify(V2, N2, F2, target, err, wn)
    out = {}
    for lv, tgt, er in ((0, p.get('tris', 2300), .02), (1, p.get('tris1', 470), .05)):
        G = lod(tgt, er, .30 if lv == 0 else .22); fl = la[G[:, 0]]; out[lv] = (G, fl)
    M.body = b; M.f = f; M.p = p; M.meta.update(len=L, wid=2 * hw, ht=H, axles=[X(b.sw[0]), X(b.sw[1])], R=b.R)
    for lv in (0, 1):
        G, fl = out[lv]
        for i in range(len(mats)):
            T = G[fl == i]
            if not len(T): continue
            v, t, n = compact(V2, T, N2); mt = mats[i]
            if mt == 'under' and names[i] in ('arch', 'belly'): t = simplify(v, n, t, 110 if lv == 0 else 36, .2, .03, opt=1); v, t, n = compact(v, t, n)
            if mt == 'GLASS':
                if lv == 0: M.mirror('glass', v, n, t, 'black', col=p.get('tint', {}).get(names[i], (0, 0, 0)))
                else: M.mirror('body1', v, n, t, 'black', col=(16, 18, 20), rough=.07)
            elif mt == 'LAMP':
                if lv == 0: M.mirror('glass', v, n, t, 'black', col=(255, 255, 255))
                else: M.mirror('body1', v, n, t, 'clearl', 'drl')
            elif mt == 'red' and lv == 1: M.mirror('body1', v, n, t, 'red', 'brake')
            else: M.mirror('body' if lv == 0 else 'body1', v, n, t, mt)
            if mt == 'LAMP' and lv == 0:                              # bowl behind the cover
                q = v - n * p.get('bowl', .05); M.mirror('body', q, n, t, 'lampin'); e = {}
                for tri in t:
                    for a, c_ in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])): e[(a, c_)] = 1
                E = [k for k in e if (k[1], k[0]) not in e]; sv = []; sf = []
                for a, c_ in E: k = len(sv); sv += [v[a] - n[a] * .002, v[c_] - n[c_] * .002, q[a], q[c_]]; sf += [(k, k + 1, k + 2), (k + 1, k + 3, k + 2)]
                vv, nn, ff = smooth_normals(np.array(sv), np.array(sf), 30); M.mirror('body', vv, nn, ff, 'lampin')
    M.regions = {n: r for n, r, _ in R}
    print(f'{name}: body {len(out[0][0]) * 2}/{len(out[1][0]) * 2} tris {time.time() - t0:.1f}s', flush=True); return M

class Draw:
    """puts lines, lamps and trim on a finished body"""
    def __init__(d, M): d.M = M; d.b = M.body; d.f = M.f; d.L = d.b.L
    def pts(d, on, path, step=.06, closed=False, inset=0.):
        q = resample(path, step, closed); b = d.b; a, z = q[:, 0], q[:, 1]; o = np.zeros_like(a); f = lambda x, y, z_: b(x, y, z_, holes=False)
        if on == 'side': A = np.stack([d.L / 2 - a, o + b.hw + .15, z], 1); B = np.stack([d.L / 2 - a, o, z], 1)
        elif on == 'front': x0 = d.L / 2 - b.xf(z) + .03; A = np.stack([x0, a, z], 1); B = np.stack([x0 - a - .4, a - (a + .4), z], 1); B[:, 1] = np.where(a < .4, a, 0); B = np.where((a < .4)[:, None], np.stack([x0 - .5, a, z], 1), np.stack([x0 - a, o, z], 1))
        elif on == 'rear': x0 = -d.L / 2 + b.xr(z) - .03; A = np.stack([x0, a, z], 1); B = np.where((a < .4)[:, None], np.stack([x0 + .6, a, z], 1), np.stack([x0 + a, o, z], 1))
        elif on == 'top': A = np.stack([d.L / 2 - a, z, o + b.ztop + .1], 1); B = np.stack([d.L / 2 - a, z, o + .3], 1)
        P, ok = hit(f, A, B); P = P[ok]; N = norm(grad(f, P)); return P - N * inset, N
    def line(d, on, path, w=.007, mat='groove', step=.11, closed=False, lift=.0012, mirror=True, layer='body', emis=0, emis2=None, inset=0., tilt=0., prof=None):
        P, N = d.pts(on, path, step, closed, inset); V, n, F, col = ribbon(P, N, w, lift, closed, prof or [(-.5, 0, -tilt), (.5, 0, tilt)]); (d.M.mirror if mirror else d.M.add)(layer, V, n, F, mat, emis, **({'emis2': emis2} if mirror and emis2 else {}))
    def shut(d, on, path, w=.0075, **k): d.line(on, path, w, 'groove', **k)
    def lens(d, on, a, z, r, mat='lens', emis='head', depth=.035, stretch=1., mirror=True, n=8, ring=True):
        P, N = d.pts(on, [(a, z), (a + .001, z)], 1); c = P[0] - N[0] * depth; ax = np.array([1., 0, 0]) * (1 if on == 'front' else -1); V, F = lathe([(0, r), (r * .35, r * .8), (r * .5, 0)], n); T = np.array([[0, 1, 0], [ax[0], 0, 0], [0, 0, 1.]]) if ax[0] > 0 else np.array([[0, -1, 0], [-1, 0, 0], [0, 0, 1.]])
        V = np.stack([ax[0] * V[:, 1], V[:, 0] * stretch, V[:, 2]], 1) + c; 
        if ax[0] > 0: F = F[:, ::-1]
        (d.M.solid)('body', V, F, mat, 60, mirror=mirror, emis=emis)
        if ring: V, F = lathe([(0, r * 1.22), (.008, r * 1.08), (-.012, r * 1.0)], n); V = np.stack([ax[0] * V[:, 1], V[:, 0] * stretch, V[:, 2]], 1) + c; d.M.solid('body', V, F[:, ::-1] if ax[0] > 0 else F, 'chrome', 60, mirror=mirror)

def mirrors(M, s, z, size=(.075, .125, .08), mat='paint', stalk=True):
    b = M.body; y0 = float(b.side_w(np.array([b.L / 2 - s]), np.array([z - .08]))[0]); a, c_, d = size; yc = y0 + c_ + .055; x = b.L / 2 - s
    f = lambda P: smax(rbox(P, (0, 0, 0), size, .055), -(P[:, 0] + a - .012 + 0 * P[:, 1]), .01)
    V, N, F = blob('mir%s' % (size,), f, (-a - .03, -c_ - .03, -d - .03), (a + .03, c_ + .03, d + .03), .012, 150); o = np.array([x, yc, z]); low = V[F].mean(1)[:, 2] < -d * .45
    for q, mt in ((~low, mat), (low, 'black')): v, t, n = compact(V, F[q], N); M.mirror('body', v + o, n, t, mt)
    q = .86; V = np.array([[-a + .006, y * c_ * q, z_ * d * q] for y, z_ in ((-.8, -1), (.8, -1), (1, -.7), (1, .7), (.8, 1), (-.8, 1), (-1, .7), (-1, -.7))]) + o; F = np.array([[0, i + 1, i] for i in range(1, 7)][:]); M.mirror('body', V, np.tile([-1., 0, 0], (8, 1)), F[:, ::-1] if np.cross(V[2] - V[0], V[1] - V[0])[0] < 0 else F, 'chrome', rough=.04)
    V, F = box((x - .02, y0 - .03, z - .075), (x + .035, yc - .03, z - .035), .01); M.solid('body', V, F, 'black', mirror=True)
    V, F = box((x + a * .55, yc + c_ * .1, z + .01), (x + a * 1.02, yc + c_ * .95, z + .022), .004); M.solid('body', V, F, 'amber', mirror=True, emis='indL', emis2='indR')
def handles(M, S, mat='paint', w=.21):
    b = M.body; d = Draw(M)
    for s, z in S:
        P, N = d.pts('side', [(s - w / 2, z), (s + w / 2, z)], w / 2); q = np.linspace(-1, 1, 7); C = np.array([np.interp(q, [-1, 0, 1], P[:, k]) for k in range(3)]).T; n = N[1]; out = .012 + .022 * (1 - q ** 4); sec = [(-.013, -.004), (-.011, .008), (.0, .012), (.011, .008), (.013, -.004)]; V = []
        for c_, o in zip(C, out):
            for dz, dn in sec: V.append(c_ + n * (o + dn) + np.array([0, 0, dz]))
        k = len(sec); F = []
        for i in range(6):
            for j in range(k - 1): a = i * k + j; F += [(a, a + 1, a + k), (a + 1, a + k + 1, a + k)]
        V = np.array(V); F = np.array(F); t = np.cross(V[F[4, 1]] - V[F[4, 0]], V[F[4, 2]] - V[F[4, 0]]); F = F if t @ n > 0 else F[:, ::-1]; M.solid('body', V, F, mat, 50, mirror=True)
        d.line('side', [(s - w * .36, z), (s + w * .36, z)], .034, 'groove', lift=.001)
def plates(M, zf, zr, front=True, sf=None, tilt=0):
    b = M.body; o = np.array
    for on, z, half in (('front', zf, 0), ('rear', zr, 1)):
        if z is None: continue
        y = np.array([-.26, .26, .26, -.26]); zz = z + np.array([-.0555, -.0555, .0555, .0555]); xs = []
        for q in (-.0555, .0555):
            sg = 1 if on == 'front' else -1; A = o([[sg * (b.L / 2 + .15), .0, z + q], [sg * (b.L / 2 + .15), .22, z + q]]); P, _ = hit(lambda x, y, z: b(x, y, z), A, A - o([[sg * .9, 0, 0]])); xs.append(sg * max(sg * P[:, 0]) + sg * .016)
        V = o([[xs[0], y[0], zz[0]], [xs[0], y[1], zz[1]], [xs[1], y[2], zz[2]], [xs[1], y[3], zz[3]]]); n = norm(np.cross(V[1] - V[0], V[2] - V[0])[None])[0] 
        if on == 'front': F = [[0, 1, 2], [0, 2, 3]]; uv = [[0, 1], [1, 1], [1, 0], [0, 0]]
        else: F = [[1, 0, 3], [1, 3, 2]]; n = -n; uv = [[1, 1], [0, 1], [0, 0], [1, 0]]
        # uv: x along the plate, y 0..1 front / 2..3 rear
        M.add('body', V, np.tile(n, (4, 1)), F, 'plate', 'plate' if half else 0, uv=np.array(uv) + [2, 2 * half]); c = V.mean(0); K = c + (V - c) * o([1, .272 / .26, 1.12]) - n * .003; K = np.vstack([K, K - n * .05]); e = [0, 1, 2, 3] if (np.cross(K[1] - K[0], K[2] - K[0]) @ n) > 0 else [3, 2, 1, 0]; G = [(e[0], e[1], e[2]), (e[0], e[2], e[3])] + [t for i in range(4) for t in ((e[i], e[i] + 4, e[(i + 1) % 4]), (e[(i + 1) % 4], e[i] + 4, e[(i + 1) % 4] + 4))]; M.solid('body', K, np.array(G), 'black')
def wheels(M, style, W=.21, inset=.012, only=None, ys=None, axles=None):
    b = M.body
    for i, (ax, part) in enumerate(zip(axles or M.meta['axles'], ('front', 'rear'))):
        if only is not None and i not in only: continue
        y = ys if ys is not None else float(b.side_w(np.array([ax]), np.array([b.R + b.Ra + .02]))[0]) - inset - W / 2; M.meta.setdefault('tracky', []).append(y)
        for lv, layer in ((0, 'body'), (1, 'body1')):
            for V, F, mat, ang in wheel(style, b.R, W, lv): V, N, F = smooth_normals(V, F, ang); o = np.array([ax, y, b.R]); M.mirror(layer, V + o, N, F, mat, part=part, pivot=(ax, b.R), **({'col': (72, 73, 75), 'rough': .5} if lv == 1 and mat == 'under' else {}))
def interior(M, rows, zseat, sdrv, seats2=True, cab=0):
    b = M.body; L = b.L; g = lambda x, y, z: b(x, y, z, holes=False) + .055
    V, F = mesh_sdf(g, (-L / 2, 0, zseat - .1), (L / 2, b.hw, b.ztop), .04, True); N = norm(grad(g, V)); F = simplify(V, N, F, 300, .05, .1); c = V[F].mean(1); n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    out = c + norm(n) * .055; keep = np.ones(len(F), bool)
    for k in ('side', 'ws', 'rs'):
        if k in M.regions: keep &= M.regions[k](out) > -.012
    keep &= (c[:, 2] > zseat - .06); F = F[keep]; top = V[F].mean(1)[:, 2] > b.zbelt + .3 * (b.ztop - b.zbelt); dash = ~top
    for q, mt in ((top, 'liner'), (dash, 'trim')): 
        if q.any(): v, t, m = compact(V, F[q], N); M.mirror('body', v, -m, t[:, ::-1], mt)
    v, t = box((-L / 2 + .3 if not cab else L / 2 - cab, -b.hw + .12, zseat - .12), (L / 2 - b.p['cowl'], b.hw - .12, zseat - .1)); M.solid('body', v, t, 'dash')
    xc = L / 2 - b.p['cowl']; zd = b.p['wsbot'] - .02; v, t = box((xc - .60, -b.hw + .16, zd - .35), (xc - .16, b.hw - .16, zd), .05); M.solid('body', v, t, 'dash', 50)
    if cab: v, t = box((L / 2 - cab - .03, -b.hw + .10, zseat - .15), (L / 2 - cab, b.hw - .10, b.ztop - .10)); M.solid('body', v, t, 'trim')
    SV, SN, SF = seat()
    for i, s in enumerate(rows):
        for y in ((-.36, .36) if i == 0 or not seats2 else (-.42, 0, .42)):
            k = np.array([1, 1. if i == 0 or not seats2 else .92, 1 if i == 0 else .9]); M.add('body', SV * k + [L / 2 - s, y * b.hw / .88, zseat], SN, SF, 'cloth')
    for (v, n, t), mt in driver(): M.add('body', v + [L / 2 - sdrv, -.36 * b.hw / .88, zseat + .05], n, t, mt, part='driver')
    from cars_fleet import face_marks; face_marks(M, (L / 2 - sdrv - .024, -.36 * b.hw / .88, zseat + .05 + .74 * .93), 'driver', .98)
    a = np.linspace(0, 2 * np.pi, 15)[:-1]; P = np.stack([np.sin(a) * .06, np.cos(a) * .18, np.sin(a) * .165], 1); V, F = tube(np.vstack([P, P[:1]]), .014, 5, caps=False); M.solid('body', V + [L / 2 - sdrv + .44, -.36 * b.hw / .88, zseat + .36], F, 'dash', 60)
def fin(M, s):
    b = M.body; x = b.L / 2 - s; z = float(b.roof(s)); V, F = tube([(x + .07, 0, z - .01), (x, 0, z + .02), (x - .07, 0, z + .055)], [.03, .022, .008], 6); M.solid('body', V, F, 'black', 60)
def wiper(M, ws=True, y0=-.1, y1=.55, both=True):
    b = M.body; f = lambda x, y, z: b(x, y, z, holes=False)
    for a, c_ in (((-.62, .02), (.02, .62)) if both else ((y0, y1),)):
        y = np.linspace(a, c_, 5); z = b.p['wsbot'] + .01 + .035 * (y - a) / (c_ - a) + .03 * np.abs(y); A = np.stack([np.full(5, b.L / 2 - b.p['cowl'] + .3), y, z], 1); P, _ = hit(f, A, A - [1.2, 0, 0]); V, F = tube(P + [.012, 0, .012], .009, 4); M.solid('body', V, F, 'black', 60)

def shift(M, dx):
    for l in M.L.values():
        for q in l: q['V'][:, 0] += dx; w = (q['P'][:, 0] == 1) | (q['P'][:, 0] == 2); q['P'][w, 1] += dx
def sign(M, on, c, w, h, uv, n=None):
    """flat sign-written panel centred at c. on: 'L','R','rear','front'; uv = (u0, v0, u1, v1) in the sign area of the atlas"""
    ax = {'L': ([-1, 0, 0], [0, 1, 0]), 'R': ([1, 0, 0], [0, -1, 0]), 'rear': ([0, -1, 0], [-1, 0, 0]), 'front': ([0, 1, 0], [1, 0, 0])}[on]; r, n = np.array(ax[0], float), np.array(ax[1], float); c = np.array(c, float); up = np.array([0, 0, 1.]); u0, v0, u1, v1 = uv
    V = np.array([c - r * w / 2 - up * h / 2, c + r * w / 2 - up * h / 2, c + r * w / 2 + up * h / 2, c - r * w / 2 + up * h / 2]); F = np.array([[0, 1, 2], [0, 2, 3]])
    if np.cross(V[1] - V[0], V[2] - V[0]) @ n < 0: F = F[:, ::-1]
    for l in ('body', 'body1'): M.add(l, V, np.tile(n, (4, 1)), F, 'plate', flat=.93, uv=np.array([[u0, v1], [u1, v1], [u1, v0], [u0, v0]]) + [4, 0])
# ---------- occlusion
def bake_ao(M, layers, rays=80, seed=3):
    import trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector
    occ = [M.merged(l) for l in layers if l in M.L]; hx, hy = M.meta['len'] / 2, M.meta['wid'] / 2; rg = np.random.default_rng(seed)
    n = 0; Vs, Fs = [], []
    for l in layers:
        if l.startswith('glass') or l not in M.L: continue
        o = M.merged(l); k = o['P'][o['F'][:, 0], 0] != 3; Vs.append(o['V']); Fs.append(o['F'][k] + n); n += len(o['V'])
    T = trimesh.Trimesh(np.vstack(Vs), np.vstack(Fs), process=False); I = RayMeshIntersector(T)
    i = np.arange(rays) + .5; ph = np.pi * (1 + 5 ** .5) * i; r = np.sqrt(i / rays); D = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - r * r)], 1)
    for l in layers:
        for q in M.L.get(l, []):
            if q['flat']: q['A'][:] = q['flat']; continue
            N = q['N']; t = norm(np.cross(N, np.where(np.abs(N[:, :1]) < .9, [[1., 0, 0]], [[0, 1., 0]]))); u = np.cross(N, t); O = q['V'] + N * (.02 if q['M'][0, 0] else .006)
            W = (t[:, None] * D[None, :, :1] + u[:, None] * D[None, :, 1:2] + N[:, None] * D[None, :, 2:]).reshape(-1, 3); P = np.repeat(O, rays, 0); loc = I.intersects_first(P, W) >= 0
            g = np.where(W[:, 2] < -1e-3, P[:, 2] / np.maximum(-W[:, 2], 1e-3), 1e9); gx = P + W * np.minimum(g, 1e3)[:, None]; under = (g < 1e8) & (np.abs(gx[:, 0]) < hx) & (np.abs(gx[:, 1]) < hy) & (P[:, 2] >= -.01)
            vis = np.where(loc, 0., np.where(under, .12, 1.)); a = vis.reshape(-1, rays).mean(1); q['A'] = np.clip(a * 1.08, .03, 1) * q['A']
def report(M):
    from collections import Counter
    c = Counter()
    for q in M.L['body']: c[next((k for k, v in MATS.items() if tuple(int(t) for t in q['C'][0]) == v[0]), '?') + ('*' if q['P'][0, 0] in (1, 2) else '')] += len(q['F'])
    print(dict(c))
def decimate_far(M, target=130):
    o = M.merged('body1'); F = simplify(o['V'], o['N'], o['F'], target, .3, .12, attrs=o['C'] / 255., wa=[.25] * 3); return o, F
if __name__ == '__main__':
    from cars_fleet import build; build([a for a in sys.argv[1:] if not a.startswith('--')], FAST)

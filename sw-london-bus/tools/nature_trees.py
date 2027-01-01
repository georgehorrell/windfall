"""Grow the tree models. python3 tools/nature_trees.py -> game/assets/nature/trees.bin.gz (+ trees.json inside its header)
Branch skeletons after Weber and Penn, tubes for wood, alpha cards for the last metre of twig. The leaves sit on rounded masses round the ends of the limbs, facing out, so a crown is closed the way a real one is; thin twigs inside it are left out. Two mesh levels per species; the far impostors are rendered from level 0 by tools/nature_impostor.mjs."""
import numpy as np, math, json, gzip, os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'game/assets/nature/trees.bin.gz')
UP = np.array([0, 1., 0]); GA = 2.39996
def nrm(v): return v / (np.linalg.norm(v) + 1e-9)
def perp(d): return nrm(np.cross(d, UP if abs(d[1]) < .95 else np.array([1., 0, 0])))
def rot(v, k, a): return v * math.cos(a) + np.cross(k, v) * math.sin(a) + k * np.dot(k, v) * (1 - math.cos(a))
TILE = {n: i for i, n in enumerate('bare whip birch gold maple oak rust willow conifer laurel ivy privet cherry dry grass shell'.split())}

class Tree:
    def __init__(s, P, seed):
        s.P = P; s.r = np.random.default_rng(seed); s.br = []; s.cards = []; s.build()
        if P.get('mass'): s.masses(*P['mass'])
    def u(s, a, b): return float(s.r.uniform(a, b))
    def grow(s, p, d, L, r, lvl, base=0., tip=.25):
        P = s.P; g = P['gnarl'][min(lvl, 3)]; tr = P['trop'][min(lvl, 3)]; n = max(3, int(round(L / P['seg'][min(lvl, 3)]))); st = L / n; pts = [p]; rad = [r]; dirs = [d]
        for i in range(n):
            t = (i + 1) / n; w = np.array([s.r.normal(), s.r.normal(), s.r.normal()]); d = nrm(d + w * g * math.sqrt(st) + UP * tr * st); p = p + d * st
            if p[1] < 1.9 and lvl > 0: p[1] = 1.9; d = nrm(d * np.array([1, .1, 1]))
            pts.append(p); rad.append(r * (1 - (1 - tip) * t)); dirs.append(d)
        s.br.append((lvl, np.array(pts), np.array(rad), base)); return pts, rad, dirs, st
    def at(s, B, t): pts, rad, dirs, _ = B; f = t * (len(pts) - 1); i = min(int(f), len(pts) - 2); q = f - i; return pts[i] * (1 - q) + pts[i + 1] * q, rad[i] * (1 - q) + rad[i + 1] * q, dirs[i + 1]
    def kids(s, B, L, lvl, a0, n, ang, ratio, start=.2, shape=lambda t: 1 - .55 * t):
        az = s.u(0, 6.28)
        for k in range(n):
            t = start + (1 - start) * (k + s.u(.2, .8)) / n; p, r, d = s.at(B, t); az += GA + s.u(-.35, .35)
            ax = rot(perp(d), d, az); c = rot(d, ax, ang * s.u(.75, 1.25)); 
            if lvl >= 1: c = nrm(c * np.array([1, s.P.get('flat', .75), 1]))
            l = L * ratio * shape(t) * s.u(.75, 1.2); s.branch(p, c, l, min(r * .72, .011 + l * s.P['thick']), lvl + 1)
    def branch(s, p, d, L, r, lvl):
        P = s.P; last = lvl >= P['levels'] or L < .55; B = s.grow(p, d, L, r, lvl, 0, .3 if not last else .2)
        if not last: k = P['kids'][min(lvl - 1, len(P['kids']) - 1)]; s.kids(B, L, lvl, 0, max(2, int(k * L + .5)), P['ang'][min(lvl, 3)], P['ratio'][min(lvl, 3)], .22)
        if last or lvl >= P['levels'] - 1: s.twigs(B, L, lvl, last)
    def twigs(s, B, L, lvl, last):
        P = s.P; sz = P['card']; n = max(1, int(L * P['cards'] * (1 if last else .5))); az = s.u(0, 6.28)
        for k in range(n + 1):
            t = 1. if k == n else .25 + .75 * (k + s.u(0, 1)) / n; p, r, d = s.at(B, t); az += GA
            c = d if k == n else rot(d, rot(perp(d), d, az), s.u(.4, 1.0)); c = nrm(c + UP * P['cdroop'] + s.r.normal(size=3) * .12)
            q = sz * s.u(.75, 1.2); side = rot(perp(c), c, s.u(0, 6.28)); names, wt = zip(*P['tiles']); w = np.array(wt, float); s.cards.append((p, c, side, q, TILE[names[int(s.r.choice(len(names), p=w / w.sum()))]], P.get('cw', .95)))
    def build(s):
        P = s.P; H = P['H']; sh = P['shape']; d = nrm(np.array([s.u(-.03, .03), 1, s.u(-.03, .03)])); tl = H * P['trunk']; T = s.grow(np.zeros(3), d, tl, P['r'], 0, tip=P.get('ttip', .55))
        if P.get('pollard'):
            m = P['pollard']; az = s.u(0, 6)
            for k in range(m):
                t = .8 + .2 * (k + .5) / m; p, r, d = s.at(T, t); az += GA; c = nrm(rot(d, rot(perp(d), d, az), 1.15 - 1.05 * k / (m - 1) + s.u(-.1, .1))); l = H * (.36 + .2 * k / (m - 1)) * s.u(.9, 1.1); B = s.grow(p, c, l, r * .55, 1, tip=.5); s.knuckle(*s.at(B, 1.))
                for q in range(2): p2, r2, d2 = s.at(B, s.u(.45, .8)); c2 = nrm(rot(d2, rot(perp(d2), d2, s.u(0, 6)), .8) + UP * .3); B2 = s.grow(p2, c2, l * s.u(.35, .6), r2 * .6, 2, tip=.75); s.knuckle(*s.at(B2, 1.))
            s.knuckle(*s.at(T, 1.)); return
        n = P['limbs']; az = s.u(0, 6.28); st = P['clear'] / P['trunk'] / H if P['clear'] < tl else .8
        for k in range(n):
            t = min(1, st + (1 - st) * (k + s.u(.1, .9)) / n); p, r, d = s.at(T, t); az += GA + s.u(-.3, .3); f = p[1] / H
            a = P['ang'][0] * (1.15 - .5 * (t - st) / max(.01, 1 - st)) * s.u(.85, 1.15); c = rot(d, rot(perp(d), d, az), a); L = sh((f * H - P['clear']) / (H - P['clear'])) * H * P['ratio'][0] * s.u(.85, 1.15); s.branch(p, c, L, min(r * .7, .02 + L * P['thick'] * 1.5), 1)
        if P.get('leader', 1): p, r, d = s.at(T, 1.); s.branch(p, d, (H - tl) * .95, r * .9, 1)
    def masses(s, count, size, per, card, keep, flat=.8):
        """leaf masses: count round lumps of radius size x height, per cards each on their outside; keep = share of the loose twig cards that stays"""
        P = s.P; H = P['H']; loose = flat > .5 and P.get('loose', 1); names, wt = zip(*P['mt']); w = np.array(wt, float) / sum(wt); r = s.r
        s.cards = [c for c in s.cards if r.random() < keep]; tips = np.array([q for l, p, _, _ in s.br if l in (1, 2) for q in (p[-1], p[len(p) * 2 // 3])]); tips = tips[tips[:, 1] > P['clear'] * .9]
        if loose: a, b, c, d = P.get('split', (1.45, .78, .74, .76)); count, size, per, card = round(count * a), size * b, round(per * c), card * d      # many small clumps with sky between them, not a few closed balls
        got = [tips[int(np.argmax(tips[:, 1]))]]                             # lumps spread evenly over the ends of the branches: always the end furthest from those already taken
        while len(got) < min(count, len(tips)): d = np.min([np.linalg.norm(tips - g, axis=1) for g in got], 0); got.append(tips[int(np.argmax(d * r.uniform(.8, 1.2, len(tips))))])
        mid = np.mean(got, 0); mid[0] = mid[2] = 0
        if P.get('round'):      # the crown a plane has in the photographs: clumps that stick out come back to a full, slightly uneven dome, those deep inside go out to it
            W, y0, y1, bare = P['round']; mid = np.array([0, (y0 + y1) / 2, 0]); Q = np.array([W, (y1 - y0) / 2, W])
            for i, g in enumerate(got): e = (g - mid) / Q; l = np.linalg.norm(e) + 1e-6; got[i] = mid + e / l * (min(l, s.u(.86, 1.06)) if l > .62 else .62 + .3 * l) * Q
        if P.get('ball'):       # a cut-back plane: its shoots stand out from the knuckles on all sides and close to one round head
            n = len(got); got = []
            for i in range(n): y = 1 - 2 * (i + .5) / n; q = math.sqrt(1 - y * y); w0 = i * GA + s.u(-.3, .3); got.append(mid + np.array([q * math.cos(w0), y, q * math.sin(w0)]) * Q * s.u(.68, .84))
        lump, mine, n0, dim = [], [], len(s.cards), P.get('dim', .45)      # dim: light left on the underside of a clump
        for g in got:
            R = size * H * s.u(.8, 1.2); g = mid + (g - mid) * (1. if loose else .92); g[1] = max(g[1], P['clear'] * .85 + R * flat * .8); az = s.u(0, 6.28); lump.append((g, R))
            few = P['round'][3] if P.get('round') and g[1] > mid[1] + .55 * Q[1] else 1      # November: the top has let go of part of its leaves
            for k in range(per):
                if few < 1 and r.random() > few: continue
                y = 1 - 1.72 * (k + .5) / per; q = math.sqrt(max(0, 1 - y * y)); az += GA; n = np.array([q * math.cos(az), y, q * math.sin(az)]); n = nrm(n + r.normal(size=3) * .18); p = g + n * np.array([R, R * flat, R]) * s.u(.72, 1.02)
                if np.dot(p - g, g - mid) < -.55 * R * np.linalg.norm(g - mid) and r.random() < .7: continue       # the side towards the middle of the tree is hidden
                tan = nrm(np.cross(n, r.normal(size=3))); c = nrm(tan * .55 + n * .6 + r.normal(size=3) * .42 + UP * (.25 + P['cdroop'] * .5)) if loose else nrm(tan * .8 + n * .5 + UP * (.3 + P['cdroop'] * .5)) if flat > .5 else nrm(np.array([math.cos(az * 1.7), s.u(-.12, .16), math.sin(az * 1.7)])); sd = nrm(np.cross(n if flat > .5 else nrm(UP + r.normal(size=3) * .22), c)); z = card * s.u(.8, 1.2)      # flat masses are the plates of a cedar
                if loose: sd = rot(sd, c, s.u(-1.1, 1.1))      # turned at random: laid flat on the clump they looked like shingles
                mine.append((len(lump) - 1, p)); s.cards.append((p - c * z * .5, c, sd, z, TILE[names[int(r.choice(len(names), p=w))]], .95, nrm(n * .75 + nrm(g - mid) * .35), dim + (1 - dim) * min(1, max(0, .5 + .6 * n[1])) * min(1, .55 + .5 * np.linalg.norm((p - mid) / np.array([P['H'] * .33] * 3)))))
        if loose:      # leaves deep inside a neighbouring lump are never seen, only painted over: out. The outline stays as it was
            G = np.array([g for g, _ in lump]); Z = np.array([[R, R * flat, R] for _, R in lump]); f = P.get('bury', .85)
            hid = [bool(((d := np.linalg.norm((q - G) / Z, axis=1)) < f)[np.arange(len(G)) != i].any()) for i, q in mine]; s.cards = s.cards[:n0] + [c for c, h in zip(s.cards[n0:], hid) if not h]
        if P.get('core'):       # a crown in leaf shuts the sky out, and gets darker towards its middle and its underside, never with an edge
            f, shade = P['core']; G = np.array([g for g, _ in lump]); RR = np.array([R for _, R in lump]); E = np.array([(np.hypot(G[:, 0], G[:, 2]) + RR).max(), 0, 0]); E = np.array([E[0], (np.abs(G[:, 1] - mid[1]) + RR * flat).max(), E[0]])
            head, own = s.cards[:n0], []; small = P.get('small', .7)
            for q, c, sd, z, tile, cw, n, ao in s.cards[n0:]:
                m = q + c * z * .5; rho = np.linalg.norm((m - mid) / E); ao = max(.17, ao * (.42 + .58 * min(1, max(0, (rho - .3) / .5))) * (.78 + .22 * min(1, max(0, .7 + (m[1] - mid[1]) / E[1]))))
                if rho > .84 and r.random() < P.get('fine', .5):      # the outline is drawn by single sprays, not by big flat bunches: two small ones for one large
                    for k in (-1, 1): d = nrm(c + sd * k * .55 + r.normal(size=3) * .2); own.append((m + sd * k * z * .24 - d * z * small * .5, d, nrm(np.cross(np.cross(d, sd), d)), z * small, tile, cw, n, ao))
                else: own.append((q, c, sd, z, tile, cw, n, ao))
            s.cards = head + own
            for g, R in lump:
                for k in range(P.get('fill', 4)):      # leaves half way in, already in shade
                    e = nrm(r.normal(size=3) + nrm(g - mid) * .5); q = g + e * R * .5; c = nrm(r.normal(size=3) + UP * .3); z = card * s.u(.95, 1.25); rho = np.linalg.norm((q - mid) / E); s.cards.append((q - c * z * .5, c, perp(c), z, TILE[names[int(r.choice(len(names), p=w))]], 1., nrm(e * .5 + nrm(g - mid) + UP * .2), .18 + .2 * min(1, rho)))
                a0 = s.u(0, 3.14)
                for k in range(2): sd = np.array([math.cos(a0 + k * 1.57), 0, math.sin(a0 + k * 1.57)]); c = nrm(UP + r.normal(size=3) * .25); z = 2 * R * f; q = g + nrm(mid - g) * min(R * .35, np.linalg.norm(mid - g)); s.cards.append((q - c * z * .5, c, sd, z, TILE[P.get('ct', 'ivy')], 1., nrm(nrm(g - mid) + UP * .2), shade))      # and right at the heart two crossed cards that close it
    def knuckle(s, p, r, d):
        """swollen fist where the shoots are cut back every winter, with a brush of new whips"""
        s.br.append((9, np.array([p - d * r * 1.2, p - d * r * .2, p + d * r * 1.1, p + d * r * 2.1]), np.array([r * .95, r * 1.75, r * 1.7, r * .5]), 0))
        for k in range(s.P['cards']): c = nrm(d * .6 + UP * .75 + s.r.normal(size=3) * .42); s.cards.append((p + d * r, c, rot(perp(c), c, s.u(0, 6.28)), s.P['card'] * s.u(.75, 1.2), TILE[s.P['tiles'][int(s.r.integers(len(s.P['tiles'])))][0]], .8))
    # ---- mesh
    def mesh(s, lod):
        P = s.P; V, N, U, A, I = [], [], [], [], []; nv = 0; H = P['H']; strip = P['bark']; slim = bool(P.get('mass')); cs = np.array([c[0] for c in s.cards]); cen = np.array([0, np.percentile(cs[:, 1], 35), 0]) if len(cs) else np.array([0, H * .6, 0]); R = np.percentile(np.linalg.norm(cs - cen, axis=1), 90) if len(cs) else 1
        sides = [(10, 6, 4, 3), (6, 4, 3, 0)][lod]
        for lvl, pts, rad, base in s.br:
            k = 6 if lvl == 9 else sides[min(lvl, 3)]
            if lvl == 9 and lod: k = 4
            if slim and lvl != 9 and (lvl > 2 or rad[0] < (.02, .05)[lod]): continue      # inside the leaves
            if k == 0 or (lod and lvl != 9 and rad[0] < .016): continue
            if lvl != 9 and len(pts) > 3:   # drop rings that hardly bend
                step = 1 if lod == 0 and lvl < 2 else max(2, (len(pts) - 1 + 1) // (3 if lvl == 2 else 2)) if lod == 0 else 3; keep = sorted(set(list(range(0, len(pts), step)) + [len(pts) - 1])); pts, rad = pts[keep], rad[keep]
            n = len(pts); tan = np.gradient(pts, axis=0); tan /= np.linalg.norm(tan, axis=1)[:, None] + 1e-9; x = perp(tan[0]); ln = 0.; rep = max(1, round(2 * math.pi * rad[0] / .55)); vs = .55 if rad[0] > .06 else .35
            for i in range(n):
                x = nrm(x - tan[i] * np.dot(x, tan[i])); y = np.cross(tan[i], x); r = rad[i]
                if i: ln += np.linalg.norm(pts[i] - pts[i - 1])
                for j in range(k + 1):
                    a = 2 * math.pi * j / k; rr = r
                    if lvl == 0:   # root flare and a little fluting
                        yb = pts[i][1]; rr = r * (1 + .55 * math.exp(-yb / .28) * (1 + .35 * math.sin(a * 4 + 1)) + .05 * math.sin(a * 3 + yb))
                    e = x * math.cos(a) + y * math.sin(a); V.append(pts[i] + e * rr); N.append(e)
                    fu = j / k * rep; fu = abs((fu + 1) % 2 - 1) if rep > 1 else j / k   # mirror when wrapped more than once: strips cannot tile in u
                    U.append(((strip + (8 + 240 * fu) / 256) / 6, ln / (vs * 2 * (1 if rep > 1 else max(.35, 2 * math.pi * rad[0] / .55)))))
                    dc = np.linalg.norm(pts[i] - cen) / R; A.append((0, min(1, .55 + .45 * min(1, dc)) if pts[i][1] > cen[1] * .5 else 1, min(1, (pts[i][1] / H) ** 2 * .35 + (.12 if lvl > 1 else 0)), (az_ph(pts[0]))))
            if rad[0] > .02:   # keep v small, it repeats
                v0 = math.floor(min(u[1] for u in U[nv:]));
            for i in range(n - 1):
                for j in range(k): a = nv + i * (k + 1) + j; b = a + k + 1; I += [a, a + 1, b, a + 1, b + 1, b]
            nv += n * (k + 1)
        cards = s.cards if lod == 0 else [c for i, c in enumerate(s.cards) if i % P.get('thin', 2) == 0] if not slim else [c for i, c in enumerate(s.cards) if i * .56 % 1 < .56]; grow = 1 if lod == 0 else P.get('fat', 1.25) if not slim else 1.26
        cards = sorted(cards, key=lambda c: -np.linalg.norm(c[0] + c[1] * c[3] * .5 - cen))      # from the outside in: what the outer leaves cover is thrown out before it is shaded
        for p, c, sd, q, tile, cw, *own in cards:
            if own: p = p - c * q * (grow - 1) * .5
            q *= grow; tx, ty = tile % 4, tile // 4; e = .004; w = q * cw / 2; dc = np.linalg.norm(p + c * q * .5 - cen) / R; ao = min(1, .38 + .62 * min(1, dc) ** 1.4) * (1 if p[1] > cen[1] else .85 + .15 * p[1] / cen[1]); ao = own[1] if own else ao; ph = az_ph(p); wd = min(1, (p[1] / H) ** 2 * .35)
            fl = 1 if s.r.random() < .5 else -1
            for (a, b) in ((-1, 0), (1, 0), (1, 1), (-1, 1)):
                pos = p + sd * a * w + c * q * b; V.append(pos); out = nrm(pos - cen); N.append(nrm(own[0] + out * .3 + UP * .1) if own else nrm(out + UP * .25)); uu = (a * fl + 1) / 2; U.append(((tx + e + (1 - 2 * e) * uu) / 4, (ty + 1 - e - (1 - 2 * e) * b) / 4)); A.append((1, ao, min(1, wd + (.6 if b else .12)), ph))
            I += [nv, nv + 1, nv + 2, nv, nv + 2, nv + 3]; nv += 4
        return np.array(V), np.array(N), np.array(U), np.array(A), np.array(I)
def az_ph(p): return (math.sin(p[0] * 1.7 + p[1] * 2.3 + p[2] * 3.1) * .5 + .5)
dome = lambda t: math.sqrt(max(.12, 1 - (max(0, t) * 1.05 - .28) ** 2 / .62)); oval = lambda t: max(.18, math.sin(math.pi * min(1, .16 + .8 * max(0, t)))) ; cone = lambda t: max(.1, 1 - .88 * max(0, t)); narrow = lambda t: max(.3, math.sin(math.pi * min(1, .3 + .62 * max(0, t))))
D = dict(gnarl=(.05, .16, .24, .3), trop=(.0, .05, .04, .0), seg=(.6, .5, .4, .35), ang=(.95, .75, .75, .7), ratio=(.42, .48, .5, .5), kids=(1.7, 2.4), levels=3, thick=.017, cards=2.2, card=1.05, cdroop=.1, leader=1, flat=.8)
SPEC = [
 ('plane', 47, dict(D, core=(.5,.1), dim=.3, mass=(30, .14, 40, 1.7, .06), split=(1.25, 1.02, .66, 1.), bury=.8, round=(7.6, 5.6, 17., .7), mt=[('maple', 1)], H=18, r=.36, trunk=.6, clear=3.7, limbs=14, shape=dome, bark=0, tiles=[('maple', 3), ('bare', 2)], ratio=(.44, .46, .5, .5), kids=(1.15, 1.7), cards=1.4, card=1.35, gnarl=(.05, .2, .28, .3))),
 ('pollard', 12, dict(D, mass=(14, .2, 26, 1.25, .08), ball=1, round=(3.9, 3., 9.9, .95), mt=[('maple', 1)], H=8.5, r=.33, trunk=.4, clear=2.9, pollard=9, limbs=0, shape=dome, bark=0, tiles=[('whip', 1)], cards=9, card=1.75, thin=2, fat=1.25, gnarl=(.05, .22, .3, .3), ttip=.75)),
 ('lime', 13, dict(D, core=(.5,.1), dim=.3, mass=(26, .135, 40, 1.45, .12), mt=[('gold', 1)], H=13, r=.24, trunk=.82, clear=2.6, limbs=17, shape=oval, bark=1, tiles=[('gold', 3), ('bare', 2)], ratio=(.33, .46, .5, .5), kids=(1.5, 2.), ang=(.85, .7, .7, .7), cards=1.5, card=1.2, ttip=.3)),
 ('maple', 14, dict(D, core=(.5,.1), dim=.32, mass=(20, .16, 40, 1.3, .12), mt=[('maple', 1)], H=10, r=.19, trunk=.66, clear=2.5, limbs=13, shape=dome, bark=5, tiles=[('maple', 4), ('bare', 1)], ratio=(.4, .48, .5, .5), kids=(1.7, 2.2), cards=1.7, card=1.05)),
 ('birch', 15, dict(D, mass=(24, .1, 30, 1.25, .4), mt=[('birch', 1)], H=12, r=.13, trunk=.92, clear=2.4, limbs=24, shape=oval, bark=3, tiles=[('birch', 1)], ratio=(.24, .5, .5, .5), kids=(1.8, 2), ang=(.75, .7, .7, .7), trop=(0, .03, -.25, -.4), levels=2, cards=3., card=1.25, cdroop=-.95, ttip=.12, gnarl=(.05, .12, .2, .2))),
 ('cherry', 16, dict(D, core=(.42,.1), dim=.34, fill=2, mass=(15, .17, 26, .95, .2), mt=[('cherry', 1)], H=6, r=.13, trunk=.4, clear=1.9, limbs=8, shape=dome, bark=2, tiles=[('cherry', 2), ('bare', 3)], ratio=(.62, .5, .5, .5), kids=(1.9, 2.8), ang=(.85, .7, .7, .7), cards=2.2, card=.8, ttip=.7)),
 ('oak', 17, dict(D, core=(.5,.1), dim=.3, mass=(29, .135, 50, 1.12, .12), mt=[('oak', 1)], H=13, r=.33, trunk=.55, clear=2.8, limbs=11, shape=dome, bark=1, tiles=[('oak', 3), ('bare', 2)], thin=2, fat=1.2, ratio=(.52, .48, .5, .5), kids=(1.3, 1.9), ang=(1.15, .85, .8, .7), cards=1.5, card=1.15, gnarl=(.07, .3, .4, .4))),
 ('ash', 18, dict(D, core=(.42,.1), dim=.34, fill=2, mass=(26, .125, 26, 1.45, .2), mt=[('dry', 3), ('gold', 1)], H=14, r=.25, trunk=.68, clear=3.2, limbs=13, shape=oval, bark=5, tiles=[('whip', 2), ('bare', 3)], ratio=(.42, .46, .5, .5), kids=(1.4, 1.9), ang=(.7, .6, .6, .6), trop=(0, .12, .12, .05), cards=1.7, card=1.25)),
 ('chestnut', 19, dict(D, core=(.5,.1), dim=.3, mass=(30, .132, 46, 1.4, .1), mt=[('rust', 1)], H=15, r=.36, trunk=.6, clear=2.6, limbs=13, shape=dome, bark=1, tiles=[('rust', 3), ('bare', 2)], ratio=(.46, .46, .5, .5), kids=(1.15, 1.7), ang=(1.05, .8, .8, .7), trop=(0, -.02, .1, .1), cards=1.5, card=1.25, cdroop=.35)),
 ('willow', 20, dict(D, H=12, r=.34, trunk=.45, clear=2.4, limbs=11, shape=dome, bark=1, tiles=[('willow', 1)], ratio=(.52, .5, .6, .5), kids=(1.3, 1.6), ang=(.95, .8, .8, .7), trop=(0, .02, -.5, -.9), levels=2, cards=3.2, card=2.3, cw=.5, cdroop=-2.6, thin=2, fat=1.2)),
 ('conifer', 21, dict(D, H=8.5, r=.15, trunk=.97, clear=.35, limbs=52, shape=cone, bark=4, tiles=[('conifer', 1)], ratio=(.25, .4, .4, .4), kids=(2., 2), ang=(1.05, .7, .7, .7), levels=1, cards=4.2, card=.95, cdroop=.25, ttip=.1, thin=2, fat=1.3)),
 ('evergreen', 22, dict(D, core=(.5,.1), ct='privet', dim=.3, fill=2, fine=.6, mass=(18, .16, 17, 1., .08), mt=[('privet', 3), ('laurel', 2)], H=7, r=.13, trunk=.7, clear=1., limbs=22, shape=oval, bark=2, tiles=[('laurel', 1)], ratio=(.34, .5, .5, .5), kids=(2.3, 2.4), levels=2, cards=2.6, card=.85, cdroop=.2, thin=2, fat=1.25)),
 ('small', 23, dict(D, core=(.5,.1), dim=.32, fill=2, mass=(14, .165, 20, .92, .1), mt=[('dry', 1)], H=6.5, r=.1, trunk=.6, clear=1.9, limbs=11, shape=oval, bark=2, tiles=[('dry', 3), ('bare', 1)], ratio=(.38, .5, .5, .5), kids=(2.1, 2.8), ang=(.8, .7, .7, .7), cards=2.2, card=.72)),
 ('hornbeam', 24, dict(D, core=(.5,.1), dim=.32, mass=(24, .12, 34, 1.4, .15), mt=[('gold', 1)], H=13, r=.19, trunk=.86, clear=2.3, limbs=24, shape=narrow, bark=5, tiles=[('gold', 2), ('bare', 1)], ratio=(.22, .48, .5, .5), kids=(1.9, 2.4), ang=(.5, .55, .6, .6), trop=(0, .25, .15, .1), levels=2, cards=2.6, card=1.15, ttip=.2)),
 ('cedar', 25, dict(D, H=17, r=.55, trunk=.8, clear=4.6, limbs=17, shape=lambda t: 1.05 - .62 * max(0, t) ** 1.4, bark=4, tiles=[('conifer', 1)], ratio=(.5, .4, .4, .4), kids=(1.1, 1.5), ang=(1.5, .7, .7, .7), trop=(0, .03, .0, 0), levels=2, cards=1.4, card=1.2, cdroop=.1, ttip=.3, flat=.25, mass=(64, .15, 30, 2., 0, .16), mt=[('conifer', 1)])),
]
def main():
    head = {'species': []}; blob = b''
    def put(a):
        nonlocal blob
        while len(blob) % 4: blob += b'\0'
        o = len(blob); blob += a.tobytes(); return o
    def pack(a):
        """columns of small whole numbers: difference to the row above, zigzag, low bytes then high bytes (gzip likes that); undone by nature_trees.js"""
        a = np.asarray(a, np.int64).reshape(len(a), -1); d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64)); d = (d + 32768) % 65536 - 32768; z = np.where(d < 0, -2 * d - 1, 2 * d).astype('<u2'); b = z.T.copy().view('u1').reshape(a.shape[1], -1, 2); return put(np.concatenate([np.concatenate([c[:, 0], c[:, 1]]) for c in b]))
    for name, seed, P in SPEC:
        t = Tree(P, seed); e = {'name': name, 'lods': []}
        for lod in (0, 1):
            V, N, U, A, I = t.mesh(lod); sc = np.abs(V).max() / 4000
            if lod == 0: e['h'] = round(float(V[:, 1].max()), 2); e['w'] = round(float(np.hypot(V[:, 0], V[:, 2]).max() * .985), 2)
            card = A[:, 0] > .5; u = np.column_stack([np.round(U[:, 0] * 4096), np.where(card, np.round(U[:, 1] * 4096), np.round(np.clip(U[:, 1], 0, 30) * 256))]); assert len(V) < 65536
            e['lods'].append(dict(nv=len(V), ni=len(I), sc=float(sc), p=pack(np.round(V / sc)), n=pack(np.round(N * 31)), u=pack(u), a=pack(np.round(np.clip(A, 0, 1) * [1, 31, 31, 15])), i=pack(I)))
        head['species'].append(e); print(name, 'h', e['h'], 'r', e['w'], 'tris', [l['ni'] // 3 for l in e['lods']], 'cards', len(t.cards))
    h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); out = len(h).to_bytes(4, 'little') + h + blob
    open(OUT, 'wb').write(gzip.compress(out, 9, mtime=0)); print(len(out), os.path.getsize(OUT))
if __name__ == '__main__': main()

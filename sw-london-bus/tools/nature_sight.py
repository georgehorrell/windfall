"""Can the driver see it? Every signal, sign and stop flag beside the routes, from 35 and 20 m before it, against the leaves of the trees. python3 tools/nature_sight.py [--fix]
--fix: a tree that hides one from both places becomes a plane with a clear trunk if it is tall; a plane grows, so that its crown starts higher; what still hides it goes. Last step of tools/nature_bake.sh."""
import sys, os, struct, glob, collections; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import *
import shapely; from PIL import Image
FIX = '--fix' in sys.argv; os.chdir(ROOT); b = gzip.open('game/assets/nature/trees.bin.gz').read(); n = struct.unpack('<I', b[:4])[0]; SP = json.loads(b[4:4 + n])['species']; PLANE = next(i for i, s in enumerate(SP) if s['name'] == 'plane')
im = np.asarray(Image.open('game/assets/nature/far.webp'))[..., 3] / 255.; TW = 136 * im.shape[1] / 2048; rh = im.shape[0] // 4; PR = []      # half width of each crown by height, from its distant picture
for i in range(len(SP)): a = np.mean([im[v * rh:(v + 1) * rh, round(i * TW):round((i + 1) * TW)] for v in range(4)], 0)[::-1]; PR.append(a.sum(1) / a.shape[1])
want = [('stop', v[8], v[9]) for v in load('game/data/net/index.json.gz')['poles']] + [(q[0], q[1], q[2]) for f in glob.glob('game/data/net/t_*.json.gz') for g in json.load(gzip.open(f))['furn'] for q in g[2] if q[0] in ('signal', 'sign')]
D = load('game/data/drives.json.gz'); LN = {r: LineString(xy(v['line'])) for r, v in D.items() if isinstance(v, dict) and 'line' in v}
def look():
    C = {os.path.basename(f)[:-8]: json.load(gzip.open(f)) for f in glob.glob('game/data/nature/*_*.json.gz')}; T = []
    for k, o in C.items():
        cx, cy = map(int, k.split('_')); T += [(cx * 250 + t[0] / 10, cy * 250 + t[1] / 10, t[2], t[3] / 100, (t[7] if len(t) > 7 and t[7] else 100) / 100, t[5], t[6] / 10, k, t) for t in o['t']]
    ST = shapely.STRtree(shapely.points([t[:2] for t in T])); bad = {}; hid = collections.Counter(); seen = 0
    for r, L in LN.items():
        for kind, px, py in want:
            p = Point(px, py)
            if L.distance(p) > 9: continue
            s = L.project(p); seen += 1; who = []
            for back in (35, 20):
                if s < back + 2: continue
                e = L.interpolate(s - back); hit = set()
                for u in np.linspace(.12, 1, 28):
                    x, y, z = e.x + (px - e.x) * u, e.y + (py - e.y) * u, 2.6 + .4 * u
                    for i in ST.query(Point(x, y).buffer(9)):
                        t = T[i]; h = int(z / (SP[t[2]]['h'] * t[3]) * rh)
                        if h >= rh or PR[t[2]][h] < .12 or math.hypot(x - t[0], y - t[1]) > PR[t[2]][h] * SP[t[2]]['w'] * t[3] * t[4]: continue
                        a = t[5] / 256 * 2 * math.pi
                        if t[5] >= 0 and (x - t[0]) * math.cos(a) + (y - t[1]) * math.sin(a) > t[6] + .1: continue      # trimmed over the road
                        hit.add(int(i))
                who.append(hit)
            if len(who) == 2 and all(who): hid[kind] += 1; bad.update({i: T[i] for w in who for i in w}); print('  hidden:', r, kind, round(s), [SP[T[i][2]]['name'] for i in set.union(*who)])
    return C, bad, hid, seen
for go in range(4):
    C, bad, hid, seen = look()
    if not FIX or not bad: break
    for t in bad.values():
        o, a = C[t[7]]['t'], t[8]; H = SP[a[2]]['h'] * a[3] / 100
        if H > 12.5 and a[2] != PLANE: a[2] = PLANE; a[3] = int(H / SP[PLANE]['h'] * 100); del a[7:]
        elif a[2] == PLANE and go < 2: a[3] = min(130, int(a[3] * 1.15) + 1)
        else: o.remove(a)
    for k in {t[7] for t in bad.values()}: (os.unlink(f'game/data/nature/{k}.json.gz'), open(f'game/data/nature/{k}.json.gz', 'wb'))[1].write(gzip.compress(json.dumps(C[k], separators=(',', ':')).encode(), 9, mtime=0))
    print('changed', len(bad))
print('hidden from the driver', dict(hid), 'of', seen); sys.exit(1 if hid else 0)

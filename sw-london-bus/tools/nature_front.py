"""Front walls and hedges behind the back of the footway: python3 tools/nature_front.py   (after nature_hand.py, before nature_gaps.py; a second run changes nothing)
tools/survey/nature_front.json: kerb line, a point on the house side, and how far behind the kerb the walls stand (1 m laser heights of 2022, dash-camera pictures of 2026 at 910-990).
Every point of a run nearer to the kerb than that goes straight back to that depth; runs that then lie on one spot go."""
import json, gzip, os, math, collections, shapely
from shapely.geometry import LineString, Point
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = R + '/game/data/nature/'; n = collections.Counter()
for s in json.load(open(R + '/tools/survey/nature_front.json')):
    L = LineString(s['kerb']); shapely.prepare(L); t = s['back']; far = Point(s['out']); a = L.interpolate(L.project(far)); m = L.project(a)
    def nrm(q):
        d = L.project(Point(q)); p, r = L.interpolate(max(0, d - 1)), L.interpolate(min(L.length, d + 1)); u, v = r.x - p.x, r.y - p.y; l = math.hypot(u, v); return -v / l, u / l, L.interpolate(d), d
    u, v, p, _ = nrm(a.coords[0]); sg = 1 if u * (far.x - p.x) + v * (far.y - p.y) > 0 else -1
    x0, y0, x1, y1 = L.buffer(12).bounds
    for X in range(math.floor(x0 / 250), math.floor(x1 / 250) + 1):
        for Y in range(math.floor(y0 / 250), math.floor(y1 / 250) + 1):
            f = f'{D}{X}_{Y}.json.gz'
            if not os.path.exists(f): continue
            c = json.load(gzip.open(f)); new = []; ch = 0
            for e in c['f']:
                q = [(X * 250 + e[i] / 10, Y * 250 + e[i + 1] / 10) for i in range(3, len(e), 2)]; mv = 0
                for i, z in enumerate(q):
                    u, v, p, d = nrm(z); off = sg * (u * (z[0] - p.x) + v * (z[1] - p.y))
                    if 0 < d < L.length and -1 < off < t - .06: q[i] = (p.x + sg * u * t, p.y + sg * v * t); mv += 1
                if mv: ch += 1; n['moved'] += 1
                if mv and len(q) > 1 and LineString(q).length < .4: n['gone'] += 1; continue
                new.append(e[:3] + [round(w) for z in q for w in ((z[0] - X * 250) * 10, (z[1] - Y * 250) * 10)] if mv else e)
            if ch:
                c['f'] = new; g = f + '.n'
                with open(g, 'wb') as o, gzip.GzipFile('', 'wb', 9, o, 0) as z: z.write(json.dumps(c, separators=(',', ':')).encode())
                os.replace(g, f)
print('front runs moved', dict(n))

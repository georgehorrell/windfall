"""How busy a footway is, 0..160 (people_crowd.js: 100 = .072 people a metre at 13:00), from the shops within 50 m. python3 tools/people_busy.py sets it (and the shop windows) anew in game/assets/people/paths.json.gz
The scale is set so that the people in view from the bus match counts in street photographs (numbers only): George Street and The Quadrant 12-15, the rest of central Richmond 8-10, King Street 7-8, residential streets and the A316 0-1.
Teddington's shops (5-6) and Hampton Hill (2-3) are CHOSEN higher than their photographs, which are from a rainy afternoon; places without photographs simply follow their shops, a GUESS."""
import gzip, json, os, numpy as np
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); BASE = {'service': 2, 'pedestrian': 30, 'footway': 4}
S = STRtree([Point(p[0] / 10, p[1] / 10) for p in json.load(gzip.open(f'{R}/tools/survey/shop_points.json.gz'))['points']])
PLACE = [(-1850, -500, 480, .28), (1925, 3590, 100, 1.9), (1800, 3440, 170, 1.35), (1690, 3170, 100, 1.2), (110, 1810, 230, .37), (-40, -350, 480, .52)]      # x, y, radius, factor: Hampton Hill, The Quadrant, George Street, Hill Street, King Street, Teddington
def busy(q, highway=None):
    n = len(S.query(q, 'dwithin', 50)); k = next((f for x, y, r, f in PLACE if (q.x - x) ** 2 + (q.y - y) ** 2 < r * r), 1); return int(round(max(BASE.get(highway, 3), min(160, 3.2 * n * k))))
def shops(a):
    """metres along the line where a shop lies on its left, within 14 m: people look in at the window there"""
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(a, axis=0).T))]; o = set(); L = LineString(a)
    for j in S.query(L, 'dwithin', 14):
        q = S.geometries[j]; s = L.project(q); k = min(len(d) - 2, int(np.searchsorted(d, s, 'right')) - 1); e = a[k + 1] - a[k]
        if 1 < s < d[-1] - 1 and e[0] * (q.y - a[k][1]) - e[1] * (q.x - a[k][0]) > 0: o.add(int(round(s)))
    return sorted(o)
if __name__ == '__main__':
    F = R + '/game/assets/people/paths.json.gz'; rows = json.load(gzip.open(F))
    for r in rows:
        a = np.cumsum(np.array(r[2], float).reshape(-1, 2), 0) / 10; d = np.r_[0, np.cumsum(np.hypot(*np.diff(a, axis=0).T))]; q = Point(np.interp(d[-1] / 2, d, a[:, 0]), np.interp(d[-1] / 2, d, a[:, 1])); r[0] = busy(q, 'service' if r[0] in (2, 4) else 'pedestrian' if r[0] in (80, 30) and not len(S.query(q, 'dwithin', 50)) else None); w = shops(a); r[3:] = [w] if w else []
    open(F, 'wb').write(gzip.compress(json.dumps(rows, separators=(',', ':')).encode(), 9, mtime=0)); b = np.array([r[0] for r in rows]); print(len(rows), 'lines; busier than 25:', int((b > 25).sum()), 'than 60:', int((b > 60).sum()))

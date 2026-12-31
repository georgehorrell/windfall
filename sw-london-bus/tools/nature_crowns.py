"""Crowns that meet: python3 tools/nature_crowns.py      after nature_hand.py and nature_belts.py. A second run changes nothing.
In rows and belts the crowns of the game stopped short of each other where the laser survey (Environment Agency, first return, half a metre) shows them closed. tools/survey/nature_crowns.json lists those trees, and the few that the laser has more than 1.2 m taller:
[cell, x, y in decimetres within it, species, size in per cent, width in per cent]. A tree that has moved, or become another species, keeps its own size."""
import json, gzip, os, collections
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); C = collections.defaultdict(dict); n = miss = 0
for c, x, y, sp, size, wide in json.load(open(ROOT + '/tools/survey/nature_crowns.json')): C[c][x, y, sp] = size, wide
for c, W in C.items():
    f = f'{ROOT}/game/data/nature/{c}.json.gz'; d = json.load(gzip.open(f)); was = json.dumps(d['t'])
    for t in d['t']:
        q = W.pop((t[0], t[1], t[2]), None)
        if q:
            if len(t) == 5: t += [-1, 0]
            t[3] = q[0]; t[7:8] = [q[1]]; n += 1
    miss += len(W)
    if json.dumps(d['t']) != was: b = gzip.compress(json.dumps(d, separators=(',', ':')).encode(), 9, mtime=0); os.unlink(f); open(f, 'wb').write(b)
print('crowns set', n, 'trees no longer there', miss)

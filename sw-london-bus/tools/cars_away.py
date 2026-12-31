"""Takes parked cars out of game/data/net that no photograph shows: list `away` in tools/survey/parked_rows.json. python3 tools/cars_away.py; after every net_bake.py, before cars_bays.py. A second run finds nothing."""
import sys, os, json, glob, gzip, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import save, ROOT
A = [a['at'] for a in json.load(open(ROOT + '/tools/survey/parked_rows.json'))['away']]; n = 0
for f in sorted(glob.glob(ROOT + '/game/data/net/t_*.json.gz')):
    t = json.load(gzip.open(f)); m = n
    for c in t['park']:
        k = [p for p in c[2] if not any(math.hypot(p[0] / 10 - x, p[1] / 10 - y) < 1.5 and p[3] != 2 for x, y in A)]; n += len(c[2]) - len(k); c[2] = k
    if n > m: save(os.path.relpath(f, ROOT), t)
print('parked cars taken out', n, 'of', len(A))

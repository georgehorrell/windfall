"""House bins before shopfronts, out of the finished net: python3 tools/nature_bins.py [--write] [net folder] [shop list]
Touches nothing but 'wheelie' records in the furniture lists; compares every file with what it was and refuses to write if anything else differs."""
import sys, os, json, gzip, glob, copy, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapely.geometry import Point
from shapely.strtree import STRtree
from nature_place import shop_yards
from net_common import ROOT, save
ARG = [a for a in sys.argv[1:] if a[:2] != '--']; NET = os.path.abspath(ARG[0]) if ARG else ROOT + '/game/data/net'
A, _ = shop_yards(*ARG[1:2]); assert A, 'no shop list'; T = STRtree(A); EXTRA = [(342.6, -239.38)]; todo = {}; n = 0      # EXTRA: blue bin before the cream house in Ferry Road, not in the photographs
for f in sorted(glob.glob(NET + '/t_*.json.gz')):
    old = json.load(gzip.open(f)); new = copy.deepcopy(old); gone = []
    for c in new.get('furn', []):
        keep = []
        for q in c[2]:
            hit = q[0] == 'wheelie' and (len(T.query(Point(q[1], q[2]), 'intersects')) or any(math.dist(q[1:3], e) < .2 for e in EXTRA)); (gone if hit else keep).append(q)
        c[2] = keep
    if not gone: continue
    a, b = copy.deepcopy(old), copy.deepcopy(new); fa, fb = a.pop('furn'), b.pop('furn')      # the proof: all else equal, and what is missing is exactly those bins
    assert a == b and len(fa) == len(fb) and all(p[:2] == q[:2] and [r for r in p[2] if r not in gone] == q[2] for p, q in zip(fa, fb)) and all(q[0] == 'wheelie' for q in gone), f
    todo[f] = new; n += len(gone)
print('bins to take out', n, 'in', len(todo), 'files; everything else equal')
if '--write' in sys.argv:
    for f, d in todo.items(): save(f, d); assert json.load(gzip.open(f)) == json.loads(json.dumps(d)), f
    print('written')

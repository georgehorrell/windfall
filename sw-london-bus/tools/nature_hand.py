"""Corrections read off photographs for single spots: python3 tools/nature_hand.py          run by tools/nature_bake.sh right after nature_place.py; only once on freshly placed cells: nature_gaps.py cuts some of these runs afterwards, and a second run would lay them down again whole.
Each spot: 'gone' = things near a point that are not there (list t/f/s, x, y, radius; a run counts when every point of it lies within; with type, height and seed behind it only a run that has them), 'new' = records in metres, otherwise as in the cells."""
import json, os, sys, gzip, math
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); D = ROOT + '/game/data/nature/'; H = json.load(open(ROOT + '/tools/survey/nature_hand.json')); C = {}; n = [0, 0]
def cell(x, y):
    k = f'{math.floor(x / 250)}_{math.floor(y / 250)}'
    if k not in C: C[k] = json.load(gzip.open(D + k + '.json.gz')) if os.path.exists(D + k + '.json.gz') else None
    return k, C[k]
def pts(L, a, X, Y): return [(X + a[i] / 10, Y + a[i + 1] / 10) for i in (range(3, len(a) - 1, 2) if L == 'f' else (0,))]
def local(L, a, X, Y): i0 = 3 if L == 'f' else 0; e = len(a) if L == 'f' else 2; return [round((v - (X if (i - i0) % 2 == 0 else Y)) * 10) if i0 <= i < e else v for i, v in enumerate(a)]
seen = set()
for s in H:
    new = []
    for L, a in s.get('new', []): i = 3 if L == 'f' else 0; k, d = cell(a[i], a[i + 1]); X, Y = [int(v) * 250 for v in k.split('_')]; new.append((k, L, local(L, a, X, Y)))
    for L, x, y, r, *w in s.get('gone', []):
        for dx in (-r, 0, r):
            for dy in (-r, 0, r):
                k, d = cell(x + dx, y + dy)
                if not d: continue
                X, Y = [int(v) * 250 for v in k.split('_')]; keep = [a for a in d[L] if (k, L, a) in new or w and a[:3] != w or not all(math.dist(p, (x, y)) <= r for p in pts(L, a, X, Y))]
                if len(keep) < len(d[L]): n[0] += len(d[L]) - len(keep); d[L] = keep; seen.add(k)
    for k, L, a in new:
        if a not in C[k][L]: C[k][L].append(a); n[1] += 1; seen.add(k)
for k in seen:
    p = D + k + '.json.gz'; b = gzip.compress(json.dumps(C[k], separators=(',', ':')).encode(), 9, mtime=0); os.unlink(p); open(p, 'wb').write(b)
print('spots', len(H), 'taken out', n[0], 'put in', n[1], 'cells', sorted(seen))

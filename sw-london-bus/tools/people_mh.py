"""MakeHuman core assets (CC0) -> morphed bodies and fitted garments, numpy only. Used by people_model.py.
Set MH to a clone of github.com/makehumancommunity/makehuman, MPFB to github.com/makehumancommunity/mpfb2, and
MHDATA to the unpacked npm package makehuman-data 0.0.2 (public/data), which carries the core clothes, hair and skins."""
import os, json, glob, functools
import numpy as np
X = os.environ.get('PEOPLE_EXT', '/tmp/claude-0/s/457095916408/scratchpad/ext')
MH = os.environ.get('MH', X + '/mh/makehuman/data'); MPFB = os.environ.get('MPFB', X + '/mpfb2full/r/src/mpfb/data')
MHDATA = os.environ.get('MHDATA', X + '/mhnpm/x/package/public/data')
# core assets the MakeHuman team lists as theirs (released CC0 in September 2020); nothing else from the package may be used
CORE = set('''female_casualsuit01 female_casualsuit02 female_elegantsuit01 female_sportsuit01 male_casualsuit01 male_casualsuit02 male_casualsuit03 male_casualsuit04
male_casualsuit05 male_casualsuit06 male_elegantsuit01 male_worksuit01 shoes01 shoes02 shoes03 shoes04 shoes05 shoes06 eyebrow001 eyebrow002 eyebrow003 eyebrow004 eyebrow005
eyebrow006 eyebrow007 eyebrow008 eyebrow009 eyebrow010 eyebrow011 eyebrow012 eyelashes01 eyelashes02 eyelashes03 eyelashes04 Low-Poly HighPolyEyes afro01 bob01 bob02 Braid01 long01 ponytail01
short01 short02 short03 short04'''.split())

def _obj(p):
    V, T, F, FT, G, g, names = [], [], [], [], [], 0, []
    for l in open(p):
        s = l.split()
        if not s: continue
        if s[0] == 'v': V.append([float(a) for a in s[1:4]])
        elif s[0] == 'vt': T.append([float(a) for a in s[1:3]])
        elif s[0] == 'g': names.append(s[1]); g = len(names) - 1
        elif s[0] == 'f':
            q = [a.split('/') for a in s[1:]]; F.append([int(a[0]) - 1 for a in q]); FT.append([int(a[1]) - 1 for a in q]); G.append(g)
    return np.array(V), np.array(T), np.array([f if len(f) == 4 else f + [f[-1]] for f in F]), np.array([f if len(f) == 4 else f + [f[-1]] for f in FT]), np.array(G), names
BASE, BUV, BF, BFT, BG, BN = _obj(MH + '/3dobjs/base.obj')
def group(name): return BG == BN.index(name)
def gverts(name): return np.unique(BF[group(name)])

@functools.lru_cache(None)
def target(rel):
    d = [l.split() for l in open(f'{MH}/targets/{rel}.target') if l[0] != '#' and l.strip()]
    return np.array([int(a[0]) for a in d], int), np.array([[float(b) for b in a[1:4]] for a in d]).reshape(-1, 3)
def names(prefix): return sorted(os.path.relpath(p, MH + '/targets')[:-7] for p in glob.glob(f'{MH}/targets/{prefix}*.target'))

def morph(gender=1., age=.5, muscle=.5, weight=.5, height=.5, prop=.6, race=(0, 0, 1), extra=()):
    """gender 0 female 1 male; age 0.1875 = 12 y, .5 = 25 y, 1 = 90 y; race (african, asian, caucasian); extra [(target, amount)]"""
    v = BASE.copy()
    def add(rel, w):
        if abs(w) < 1e-4: return
        i, d = target(rel); np.add.at(v, i, d * w)
    G = {'female': 1 - gender, 'male': gender}
    A = {'child': np.clip((.5 - age) / .3125, 0, 1), 'old': np.clip((age - .5) / .5, 0, 1)}; A['young'] = 1 - A['child'] - A['old']
    tri = lambda x, n: {'min' + n: max(0, 1 - 2 * x), 'max' + n: max(0, 2 * x - 1), 'average' + n: 1 - abs(2 * x - 1)}
    M, W, r = tri(muscle, 'muscle'), tri(weight, 'weight'), np.array(race, float) / sum(race)
    for g, gw in G.items():
        for a, aw in A.items():
            if gw * aw == 0: continue
            for i, n in enumerate(('african', 'asian', 'caucasian')): add(f'macrodetails/{n}-{g}-{a}', r[i] * gw * aw)
            for m, mw in M.items():
                for w, ww in W.items():
                    q = gw * aw * mw * ww
                    if q == 0: continue
                    add(f'macrodetails/universal-{g}-{a}-{m}-{w}', q)
                    h = 'maxheight' if height > .5 else 'minheight'; add(f'macrodetails/height/{g}-{a}-{m}-{w}-{h}', q * abs(2 * height - 1))
                    h = 'idealproportions' if prop > .5 else 'uncommonproportions'; add(f'macrodetails/proportions/{g}-{a}-{m}-{w}-{h}', q * abs(2 * prop - 1))
    for rel, w in extra: add(rel, w)
    return v

_W = json.load(open(MPFB + '/rigs/standard/weights.game_engine.json'))['weights']; _R = json.load(open(MPFB + '/rigs/standard/rig.game_engine.json')); _R = _R.get('bones', _R)
def joint(v, name): return v[gverts(name)].mean(0)
BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head',
         'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'fing_l', 'fing2_l', 'thumb_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'fing_r', 'fing2_r', 'thumb_r',
         'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r']
PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 9, 3, 13, 14, 15, 16, 17, 16, 0, 20, 21, 22, 0, 24, 25, 26]
_map = {b: i for i, b in enumerate(BONES)}
def _bone(n):
    if n in _map: return _map[n]
    s = n[-2:]
    if n.startswith('thumb'): return _map['thumb' + s]
    if n[:4] in ('inde', 'midd', 'ring', 'pink'): return _map[('fing' if '_01_' in n else 'fing2') + s]
    return 0
BW = np.zeros((len(BASE), len(BONES)))
for n, l in _W.items():
    for i, w in l: BW[i, _bone(n)] += w
_s = BW.sum(1, keepdims=True); BW[_s[:, 0] == 0, 0] = 1; BW /= BW.sum(1, keepdims=True)
def joints(v):
    J = []
    for b in BONES:
        if b.startswith('fing'):
            s = b[-1]; k = '1' if b.startswith('fing_') else '2'; J.append(np.mean([joint(v, f'joint-{s}-finger-{f}-{k}') for f in '2345'], 0)); continue
        q = b if not b.startswith('thumb') else 'thumb_01_' + b[-1]; J.append(joint(v, _R[q]['head']['cube_name']))
    return np.array(J)

@functools.lru_cache(None)
def asset(kind, name):
    assert name in CORE, name + ' is not a MakeHuman core asset'
    j = json.load(open(glob.glob(f'{MHDATA}/proxies/{kind}/{name}/*.json')[0])); m = j['metadata']; f, i, F, FT = j['faces'], 0, [], []
    while i < len(f):                                                  # three.js JSON v3: bit0 quad, bit1 material, bit3 face-vertex uv
        t = f[i]; i += 1; n = 4 if t & 1 else 3; a = f[i:i + n]; i += n + (1 if t & 2 else 0) + (1 if t & 4 else 0)
        u = f[i:i + n] if t & 8 else [0] * n; i += n if t & 8 else 0
        if n == 3: a = a + [a[2]]; u = u + [u[2]]
        F.append(a); FT.append(u)
    uv = np.array(j['uvs'][0]).reshape(-1, 2); png = [p for p in glob.glob(f'{MHDATA}/proxies/{kind}/{name}/textures/*.png')]
    d = np.array(m['deleteVerts'], bool); return dict(ref=np.array(m['ref_vIdxs']), w=np.array(m['weights']), off=np.array(m['offsets']), F=np.array(F), FT=np.array(FT), uv=uv, png=png, delete=d, base=np.array(j['vertices']).reshape(-1, 3))
def fit(a, v):
    """MHCLO rule: barycentric point on three body vertices plus an offset. Offsets scale with the body."""
    s = np.ptp(v[gverts('body')], 0) / np.ptp(_ref()[gverts('body')], 0); s = np.clip(s, .6, 1.3)
    return (v[a['ref']] * a['w'][..., None]).sum(1) + a['off'] * s
@functools.lru_cache(None)
def _ref(): return morph()
def to3(v): return np.stack([v[..., 2], v[..., 1], -v[..., 0]], -1) * .1     # MakeHuman (x = their left, y up, z forward, dm) -> game (x forward, y up, z = their right, m)

"""Builds every bus asset. Run with Blender's python: <venv>/bin/python tools/bus_model.py [spec ext int cab lod tex] (default: all)
GLBs hold raw geometry plus vertex colour (sqrt-coded, alpha = coded roughness/metalness); game/bus/model.js owns the materials.
Needs @gltf-transform/cli: set GLTFT to its binary, or npx is used."""
import sys, os, subprocess, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bus_spec
from bus_lib import *
OUT = os.path.normpath(bus_spec.OUT); GT = os.environ.get('GLTFT'); GT = [GT] if GT else ['npx', '-y', '@gltf-transform/cli']
want = [a for a in sys.argv[1:] if not a.startswith('-')] or ['spec', 'ext', 'int', 'cab', 'lod', 'tex']
def pack(name, parts, occl, dist=.6, rays=24, flat=(), extras=None, sqrt=True, floor=.0):
    """parts -> AO -> glb. flat: names that get no AO (glass, lamps)"""
    t = time.time(); soups = {p.name: p.soup() for p in parts if p.tris}; tree = bvh([soups[p.name] if p.name in soups else p.soup() for p in occl]) if occl and occl != 'self' else None; items = []; n = 0
    for p in parts:
        if not p.tris: continue
        P, N, C, U, T = weld(soups[p.name]); C = C.copy()
        if occl == 'self' and p.name not in flat: tree = bvh([soups[p.name]])
        if tree and p.name not in flat: d, k = (p.aod if hasattr(p, 'aod') else (dist, rays)); a = ao(tree, P, N, d, k); C[:, :3] *= (floor + (1 - floor) * np.clip(a, 0, 1))[:, None]
        if sqrt: C[:, :3] = np.sqrt(np.clip(C[:, :3], 0, 1))
        at = dict(P=P, N=N, C=C); 
        if np.any(U): at['U'] = U
        items.append((p.name, at, T, getattr(p, 'extras', None))); n += len(T); print(f'  {name}/{p.name}: {len(T)} tris {len(P)} verts')
    raw = os.path.join(os.environ.get('TMPDIR', '/tmp'), f'bus_{name}_{os.getpid()}.glb'); out = os.path.join(OUT, f'bus_{name}.glb'); write_glb(raw, items)
    subprocess.run([*GT, 'meshopt', raw, out, '--quantize-position', '16', '--quantize-normal', '12', '--quantize-texcoord', '14', '--level', 'medium'], check=True, stdout=subprocess.DEVNULL); os.remove(raw)
    print(f'{name}: {n} tris, {os.path.getsize(out) / 1e3:.0f} kB, {time.time() - t:.1f}s')

if 'spec' in want: bus_spec.write()
if {'ext', 'lod'} & set(want):
    import bus_ext as E
    names = 'paint trim glass windscreen lamps led decals caster mirh mirs'.split(); P = {k: Part(k, k) for k in names}
    E.body(P['paint'], P['trim']); E.lamps(P['trim'], P['lamps'], P['glass']); E.glazing(P['glass']); E.windscreen(P['windscreen']); E.fittings(P['trim'], None); E.mirrors(P['mirh'], P['lamps'], P['mirs']); E.displays(P['led'], P['trim']); E.decals(P['decals']); E.caster(P['caster'])
    wf, wr = Part('wheelF', 'uber'), Part('wheelR', 'uber'); E.wheel(wf, False); E.wheel(wr, True)
    lf, lg = Part('leaf', 'uber'), Part('leafGlass', 'glass'); E.leaf(lf, lg, .59, 1); lf2, lg2 = Part('leafC', 'uber'), Part('leafCGlass', 'glass'); E.leaf(lf2, lg2, .64, 1)
    wp = Part('wiper', 'uber'); E.wiper(wp, .60, .80)
    import json; json.dump(dict(mirrors=E.MIRR, wipers=E.wipers(), led=dict(E.LED, W=E.LEDW, H=E.LEDH)), open(os.path.join(OUT, 'bus_ext.json'), 'w'))
    if 'ext' in want:
        pack('ext', [*P.values()], [P['paint'], P['trim'], P['mirh'], P['mirs']], dist=.35, flat=('paint', 'glass', 'windscreen', 'lamps', 'led', 'decals', 'caster'))
        for p in (wf, wr, lf, lf2, wp): p.aod = (.12, 20)
        pack('mov', [wf, wr, lf, lg, lf2, lg2, wp], 'self', flat=('leafGlass', 'leafCGlass'))
    if 'lod' in want:
        l = Part('body', 'lod'); E.lod(l); pack('lod', [l], [l], dist=.5, sqrt=False)
if 'int' in want: 
    import bus_int as I; I.build(pack)
if 'cab' in want:
    import bus_cab as K; K.build(pack)
if 'tex' in want:
    import bus_tex as X; X.build(OUT)

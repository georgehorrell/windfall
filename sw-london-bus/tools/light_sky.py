#!/usr/bin/env python3
"""Bake the sky for game/fx/light.js: python3 tools/light_sky.py [width=3072] [row height=512] [--keep dir] [--preview]
Compiles tools/light_sky.c, runs it, and packs game/assets/sky/{atm.bin, clouds0..2.webp, sky.json}. Nothing is downloaded: the sky is computed."""
import json, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '..', 'game', 'assets', 'sky')
num = [int(a) for a in sys.argv[1:] if a.isdigit()]; W, H = (num + [3072, 512][len(num):])[:2]
tmp = sys.argv[sys.argv.index('--keep') + 1] if '--keep' in sys.argv else tempfile.mkdtemp(); os.makedirs(tmp, exist_ok=True); os.makedirs(out, exist_ok=True)
if '--pack' not in sys.argv:
    subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-o', tmp + '/bake', here + '/light_sky.c', '-lm', '-lpthread'])
    subprocess.check_call(['nice', tmp + '/bake', tmp, str(W), str(H)])
NS, EL, AZ = 5, 32, 32
a = np.fromfile(tmp + '/atm.f32', 'f4').reshape(-1, 13 + EL * AZ * 3)
a[:, 1:] = np.log2(np.maximum(a[:, 1:], 1e-9)); a.astype('<f2').tofile(out + '/atm.bin')
c0, c1 = (np.fromfile(tmp + f'/cloud{k}.f32', 'f4').reshape(NS + 2, H, W) for k in (0, 1))
rows = [('S0', c0[0]), ('S1', c0[1]), ('S2', c0[2]), ('S3', c0[3]), ('S4', c0[4]), ('A', c0[5]), ('T', c0[6]), ('OA', c1[5]), ('OT', c1[6])]
rng = np.random.default_rng(1); scale = []; q = []
for n, r in rows:
    m = 1.0 if n in ('T', 'OT') else float(np.percentile(r, 99.9)) * 1.05; scale.append(round(m, 5)); v = np.sqrt(np.clip(r / m, 0, 1)); print(n, 'max', m, 'mean', r.mean())
    q.append(np.clip(np.floor(v * 255 + rng.random(v.shape)), 0, 255).astype('u1'))
for i in range(3): Image.fromarray(np.concatenate(q[3 * i:3 * i + 3])).convert('RGB').save(f'{out}/clouds{i}.webp', quality=82, method=6)
json.dump({'w': W, 'h': H, 'nel': a.shape[0], 'el': EL, 'az': AZ, 'names': [n for n, _ in rows], 'scale': scale, 'hours': [11.75, 14.25, 15.5, 16.1, 16.5]}, open(out + '/sky.json', 'w'))
for f in sorted(os.listdir(out)): print(f, os.path.getsize(out + '/' + f) // 1024, 'KB')

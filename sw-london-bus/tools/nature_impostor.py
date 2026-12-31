import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
D, n = sys.argv[1], int(sys.argv[2]); TW, TH, K = 136, 256, 4; W = 2048; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'game/assets/nature/')
F = ('far_summer.webp', 'far_n_summer.webp') if os.environ.get('SEASON') == 'summer' else ('far.webp', 'far_n.webp')
col = np.zeros((TH * 4, W, 4), np.float32); nor = np.zeros((TH * 4, W, 3), np.float32) + .5
f = lambda a: a.reshape(TH, K, TW, K, -1).mean((1, 3))
for i in range(n):
    for v in range(4):
        a, b = [np.frombuffer(open(f'{D}/{i}_{v}_{m}.raw', 'rb').read(), np.uint8).reshape(TH * K, TW * K, 4)[::-1].astype(np.float32) / 255 for m in (0, 1)]
        al = f(a[..., 3:]); m = al[..., 0] > .02; ix = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True)
        c = f(a[..., :3] ** 2.2 * a[..., 3:]) / np.maximum(al, 1e-4); c = c[ix[0], ix[1]] ** (1 / 2.2); q = f(b[..., :3] * b[..., 3:]) / np.maximum(al, 1e-4); q = q[ix[0], ix[1]]
        al[:, 0] = al[:, -1] = 0; al[0] = 0; y, x = v * TH, i * TW; col[y:y + TH, x:x + TW] = np.dstack([c, al]); nor[y:y + TH, x:x + TW] = q
col = np.dstack([np.asarray(Image.fromarray(col[..., k], 'F').resize((1792, 896), Image.LANCZOS)) for k in range(4)])      # channel by channel: resizing RGBA leaves the clear parts black, and the edge of every far tree with them
Image.fromarray((np.clip(col, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(OUT + F[0], quality=68, alpha_quality=88, method=6, exact=True)
Image.fromarray((np.clip(nor, 0, 1) * 255 + .5).astype(np.uint8)).resize((W // 2, TH * 2), Image.BOX).save(OUT + F[1], quality=80, method=6)
print([os.path.getsize(OUT + f) for f in F])

"""The kind of ground at a point, from the raster in game/data/ground (kinds: tools/ground_bake.py)."""
import os, gzip, struct, math, numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); N = 500; ras = {}
def kind(x, y):
    c = math.floor(x / 250), math.floor(y / 250)
    if c not in ras:
        f = f'{ROOT}/game/data/ground/{c[0]}_{c[1]}.bin.gz'; ras[c] = np.full((N, N), 255, 'u1')
        if os.path.exists(f): b = gzip.open(f).read(); web = struct.unpack('<11I', b[:44])[9]; ras[c] = np.frombuffer(b[len(b) - web - N * N:len(b) - web], 'u1').reshape(N, N)
    return int(ras[c][int((y - c[1] * 250) * 2), int((x - c[0] * 250) * 2)])

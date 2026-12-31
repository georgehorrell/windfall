"""Turns the triangles of the figures that face away from their own normals (hair cards mostly): people are drawn on both sides, so such a triangle is lit from the wrong side.
people_model.py calls turned() as it writes; on the file as it is: python3 tools/people_turn.py. Vertices stay in order of first use, tools/split_packs.mjs counts on that."""
import gzip, json, os, struct, numpy as np
def turned(V, F, N):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); F = F.copy(); w = (n[:, None] * N[F]).sum((1, 2)) < 0; F[w] = F[w][:, [0, 2, 1]]; return F, int(w.sum())
if __name__ == '__main__':
    P = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/game/assets/people/people.bin.gz'; raw = bytearray(gzip.open(P).read()); n = struct.unpack('<I', raw[:4])[0]; H = json.loads(raw[4:4 + n]); o0 = 4 + n; k = t = 0
    COL = dict(p=(3, '<i2', 1), n=(4, 'i1', 1), ao=(1, 'u1', 1), uv=(2, '<u2', 1), si=(4, 'u1', 0), sw=(4, 'u1', 0))            # as write() in people_model.py packs them: width, kind, as differences
    def get(o, m, w, T, d=1):
        s = np.dtype(T).itemsize; a = np.frombuffer(bytes(raw[o0 + o:o0 + o + m * w * s]), np.uint8).reshape(s, -1).T.copy().view(T).reshape(w, m).T; return np.cumsum(a, 0, dtype=T) if d else a
    def put(o, a, d=1):
        d = np.concatenate([a[:1], np.diff(a, axis=0)]) if d else a; b = np.ascontiguousarray(d.T); s = b.itemsize; b = np.frombuffer(b.tobytes(), np.uint8).reshape(-1, s).T.tobytes(); raw[o0 + o:o0 + o + len(b)] = b
    for v in H['variants']:
        for l in v['lod']:
            m = l['nv']; A = {c: get(l[c], m, w, T, d) for c, (w, T, d) in COL.items()}; F, c = turned(A['p'].astype(float), get(l['ix'], l['ni'] // 3, 3, '<u2').astype(int), A['n'][:, :3].astype(float)); k += c; t += len(F)
            if not c: continue
            _, i0 = np.unique(F, return_index=True); od = F.ravel()[np.sort(i0)]; assert len(od) == m; rm = np.empty(m, int); rm[od] = np.arange(m); put(l['ix'], rm[F].astype('<u2'))
            for q, (w, T, d) in COL.items(): put(l[q], A[q][od], d)
    z = gzip.compress(bytes(raw), 9, mtime=0); os.remove(P); open(P, 'wb').write(z); print(k, 'of', t, 'triangles turned;', len(z) // 1024, 'kB')

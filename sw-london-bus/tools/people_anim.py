"""CMU motion capture (free for any use, credited) and hand-posed clips -> one shared 28-bone skeleton. Imported by people_model.py.
Rest pose of every bone is the identity, so a clip frame is just local quaternions plus a pelvis offset."""
import numpy as np, os
from people_mh import BONES, PARENT, X
CMU = os.environ.get('CMU', X + '/cmu/data')
B = {b: i for i, b in enumerate(BONES)}
def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)
def qinv(a): return a * [-1, -1, -1, 1]
def qrot(q, v): u = q[..., :3]; t = 2 * np.cross(u, v); return v + q[..., 3:] * t + np.cross(u, t)
def qax(ax, deg):
    ax = np.array(ax, float); ax /= np.linalg.norm(ax); r = np.radians(np.asarray(deg, float))[..., None] / 2; return np.concatenate([np.sin(r) * ax, np.cos(r)], -1)
def qft(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); c = np.cross(a, b); w = 1 + a @ b
    if w < 1e-6: return qax(np.cross(a, [0, 1, .1]), 180)
    q = np.array([*c, w]); return q / np.linalg.norm(q)
def qnorm(q): return q / np.linalg.norm(q, axis=-1, keepdims=True)
ID = np.array([0, 0, 0, 1.])

def load(path):
    """-> names, parents, dt, global rotations Q (frame 0 is a T-pose) and joint positions P in metres; frame x forward, y up, z to their right"""
    L = open(path).read().split('\n'); names, par, off, ch, st, i = [], [], [], [], [], 0
    while not L[i].startswith('MOTION'):
        s = L[i].split(); i += 1
        if not s: continue
        if s[0] in ('ROOT', 'JOINT'): names.append(s[1]); par.append(st[-1] if st else -1); off.append(None); ch.append([]); cur = len(names) - 1
        elif s[0] == 'End': cur = -2
        elif s[0] == '{': st.append(cur)
        elif s[0] == '}': st.pop()
        elif s[0] == 'OFFSET' and st[-1] >= 0: off[st[-1]] = [float(a) for a in s[1:4]]
        elif s[0] == 'CHANNELS': ch[st[-1]] = s[2:]
    n = int(L[i + 1].split()[1]); dt = float(L[i + 2].split()[2]); D = np.array([[float(a) for a in l.split()] for l in L[i + 3:i + 3 + n]])
    ax = {'X': (1, 0, 0), 'Y': (0, 1, 0), 'Z': (0, 0, 1)}; Q = np.zeros((n, len(names), 4)); P = np.zeros((n, len(names), 3)); c = 0
    for j, nm in enumerate(names):
        q = np.tile(ID, (n, 1)); t = np.tile(np.array(off[j]), (n, 1))
        for k in ch[j]:
            if k.endswith('position'): t[:, 'XYZ'.index(k[0])] = D[:, c]
            else: q = qmul(q, qax(ax[k[0]], D[:, c]))
            c += 1
        p = par[j]
        if p < 0: Q[:, j], P[:, j] = q, t
        else: Q[:, j] = qmul(Q[:, p], q); P[:, j] = P[:, p] + qrot(Q[:, p], t)
    P *= .0254 / .45                                                  # CMU units
    R = qax((0, 1, 0), 90)                                             # they face +Z with +X on their left; we face +X with +Z on the right
    return dict(names=names, par=par, dt=dt, Q=qmul(np.broadcast_to(R, Q.shape), Q), P=qrot(np.broadcast_to(R, Q.shape), P))
SRC = {'pelvis': 'Hips', 'spine_01': 'LowerBack', 'spine_02': 'Spine', 'spine_03': 'Spine1', 'neck_01': 'Neck1', 'head': 'Head', 'clavicle': 'Shoulder', 'upperarm': 'Arm', 'lowerarm': 'ForeArm', 'hand': 'Hand', 'thigh': 'UpLeg', 'calf': 'Leg', 'foot': 'Foot', 'ball': 'ToeBase'}
AIM = {'upperarm': ('lowerarm', 'ForeArm'), 'lowerarm': ('hand', 'Hand'), 'thigh': ('calf', 'Leg'), 'calf': ('foot', 'Foot')}
def retarget(b, J):
    """global rotations on our skeleton (rest joints J) for every source frame after the T-pose"""
    n = b['names']; out = np.zeros((len(b['Q']) - 1, len(BONES), 4)); out[:] = ID
    for i, bn in enumerate(BONES):
        k, s = (bn[:-2], {'l': 'Left', 'r': 'Right'}[bn[-1]]) if bn[-2:] in ('_l', '_r') else (bn, '')
        if k not in SRC: continue
        j = n.index(s + SRC[k]); D = qmul(b['Q'][1:, j], qinv(b['Q'][0, j])); A = ID
        if k in AIM: A = qft(J[B[AIM[k][0] + bn[-2:]]] - J[i], b['P'][0, n.index(s + AIM[k][1])] - b['P'][0, j])
        out[:, i] = qmul(D, np.broadcast_to(A, D.shape))
        if k == 'hand': out[:, i] = qmul(D, np.broadcast_to(qft(J[i] - J[B['lowerarm' + bn[-2:]]], b['P'][0, j] - b['P'][0, n.index(s + 'ForeArm')]), D.shape))
    for i, bn in enumerate(BONES):
        if bn[:5] in ('fing_', 'fing2', 'thumb'): out[:, i] = out[:, PARENT[i]]
    return out
def tolocal(G):
    L = G.copy()
    for i, p in enumerate(PARENT):
        if p >= 0: L[:, i] = qmul(qinv(G[:, p]), G[:, i])
    return L
def fk(L, J, root=None):
    G = np.zeros_like(L); P = np.zeros(L.shape[:-1] + (3,))
    for i, p in enumerate(PARENT):
        if p < 0: G[:, i] = L[:, i]; P[:, i] = J[i] + (0 if root is None else root)
        else: G[:, i] = qmul(G[:, p], L[:, i]); P[:, i] = P[:, p] + qrot(G[:, p], J[i] - J[p])
    return G, P

def slerp(a, b, t):
    b = np.where((a * b).sum(-1, keepdims=True) < 0, -b, b); return qnorm(a + (b - a) * t)
def resample(L, R, t):
    i = np.clip(np.floor(t).astype(int), 0, len(L) - 2); f = (t - i)[:, None]; return slerp(L[i], L[i + 1], f[..., None]), R[i] * (1 - f) + R[i + 1] * f
def loopfix(L, R, L1, R1):
    """spread the mismatch between the end (L1, R1) and the start over the whole clip"""
    n = len(L); w = (np.arange(n) / n)[:, None]
    dq = qmul(qinv(L1), L[0]); dq = np.where(dq[..., 3:] < 0, -dq, dq); d = slerp(np.broadcast_to(ID, (n,) + dq.shape), np.broadcast_to(dq, (n,) + dq.shape), w[..., None])
    return qmul(L, d), R + (R[0] - R1) * w
def heading(P): return P / (np.linalg.norm(P, axis=-1, keepdims=True) + 1e-9)
def cycle(path, J, N=32, run=False):
    """one full stride, left heel strike to left heel strike, straightened to walk along +x on the spot"""
    b = load(f'{CMU}/{path[:3]}/{path[4:]}.bvh'); G = retarget(b, J); n = b['names']; hip = b['P'][1:, 0]; k = max(1, int(.12 / b['dt'])); T = len(hip)
    leg = np.linalg.norm(b['P'][0, n.index('LeftUpLeg')] - b['P'][0, n.index('LeftLeg')]) + np.linalg.norm(b['P'][0, n.index('LeftLeg')] - b['P'][0, n.index('LeftFoot')])
    mine = np.linalg.norm(J[B['thigh_l']] - J[B['calf_l']]) + np.linalg.norm(J[B['calf_l']] - J[B['foot_l']]); sc = mine / leg
    v = (hip[np.minimum(np.arange(T) + k, T - 1)] - hip[np.maximum(np.arange(T) - k, 0)]) * [1, 0, 1]; v = heading(v)
    s = ((b['P'][1:, n.index('LeftFoot')] - hip) * v).sum(1); w = int(.25 / b['dt'])
    pk = [i for i in range(w // 2, T - w // 2) if s[i] == s[max(0, i - w):i + w].max() and s[i] > .15 * leg]
    best = None; L = tolocal(G)
    for a, c in zip(pk, pk[1:]):
        if not (.45 < (c - a) * b['dt'] < 1.9): continue
        d = heading((hip[c] - hip[a]) * [1, 0, 1]); err = np.abs(L[a, 1:] - L[c, 1:]).sum() + 6 * np.abs(v[a:c] @ np.cross([0, 1, 0], d)).max() + 3 * abs(hip[a, 1] - hip[c, 1])
        if best is None or err < best[0]: best = (err, a, c, d)
    err, a, c, d = best; R = qax((0, 1, 0), np.degrees(np.arctan2(d[2], d[0]))); G2 = qmul(np.broadcast_to(R, G.shape), G); dist = np.linalg.norm((hip[c] - hip[a]) * [1, 0, 1]); dur = (c - a) * b['dt']
    r = qrot(np.broadcast_to(R, (len(hip), 4)), hip); r = r - r[a]; r[:, 0] -= dist * (np.arange(T) - a) / (c - a); r[:, 1] += hip[a, 1] - b['P'][0, 0, 1]
    r[:, 0] -= r[a:c, 0].mean(); r[:, 2] -= r[a:c, 2].mean(); L = tolocal(G2); t = a + np.arange(N) * (c - a) / N; Lo, Ro = resample(L, r * sc, t); Lo, Ro = loopfix(Lo, Ro, L[c], r[c] * sc)
    _, P = fk(Lo, J, Ro); low = np.minimum.reduce([P[:, B['foot_l'], 1] - J[B['foot_l'], 1], P[:, B['foot_r'], 1] - J[B['foot_r'], 1], P[:, B['ball_l'], 1] - J[B['ball_l'], 1], P[:, B['ball_r'], 1] - J[B['ball_r'], 1]])
    lift = np.maximum(0, low - np.sort(low)[:5].mean()) if run else low * 0
    print(f'{path}: loop error {err:.2f}, {dur:.2f} s, {dist * sc:.2f} m, {dist * sc / dur:.2f} m/s')
    return dict(L=Lo, R=Ro, lift=lift, stride=dist * sc / mine, dur=dur)
def idle(path, J, t0, dur, fps=10, fade=1.2):
    b = load(f'{CMU}/{path[:3]}/{path[4:]}.bvh'); G = retarget(b, J); hip = b['P'][1:, 0]; f = 1 / b['dt']; N = int(dur * fps); a = t0 * f
    fwd = qrot(G[int(a):int(a + dur * f), 0], np.array([1., 0, 0])).mean(0); G = qmul(np.broadcast_to(qax((0, 1, 0), np.degrees(np.arctan2(fwd[2], fwd[0]))), G.shape), G); R = qax((0, 1, 0), np.degrees(np.arctan2(fwd[2], fwd[0])))
    r = qrot(np.broadcast_to(R, (len(hip), 4)), hip - b['P'][0, 0]); r = (r - [r[int(a):int(a + dur * f), 0].mean(), 0, r[int(a):int(a + dur * f), 2].mean()]) * .93
    L = tolocal(G); t = a + np.arange(N) * f / fps; Lo, Ro = resample(L, r, t); Lp, Rp = resample(L, r, t[:int(fade * fps)] - 0 + 0); n = int(fade * fps)
    Le, Re = resample(L, r, np.minimum(t[-1] + (np.arange(n) + 1) * f / fps, len(L) - 2)); w = (np.arange(n) / n)[:, None]; w = w * w * (3 - 2 * w)
    Lo[:n] = slerp(Le, Lo[:n], w[..., None]); Ro[:n] = Re * (1 - w) + Ro[:n] * w; return dict(L=Lo, R=Ro, lift=np.zeros(N), stride=0, dur=dur)
def quiet(J, n=5, dur=7):
    """the calmest stretches of the two 'wait for bus' takes: little turning, no pacing"""
    c = []
    for p in ('040/40_10', '040/40_11'):
        b = load(f'{CMU}/{p[:3]}/{p[4:]}.bvh'); f = 1 / b['dt']; hip = b['P'][1:, 0]; F_ = qrot(b['Q'][1:, 0], np.array([1., 0, 0])); T = len(hip) / f; feet = [b['P'][1:, b['names'].index(k)] for k in ('LeftFoot', 'RightFoot')]
        for t in np.arange(.5, T - dur - 1.5, .5):
            s = slice(int(t * f), int((t + dur + 1.2) * f), 6); c.append((np.ptp(hip[s][:, [0, 2]], 0).sum() + sum(np.ptp(q[s], 0).sum() for q in feet) + .6 * np.linalg.norm(F_[s] - F_[s].mean(0), axis=1).max(), p, t))
    c.sort(); o = []
    for e, p, t in c:
        if all(q != p or abs(t - u) > dur * .8 for _, q, u in o): o.append((f'idle_{"abcdefgh"[len(o)]}', p, t)); print('idle', p, t, round(e, 2))
        if len(o) == n: break
    return o

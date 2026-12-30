"""python3 tools/ground_patch_check.py FROM TO: what ground_patch changed, measured again on its own: changed cells, area per kind at 60,000 places per cell (a centimetre along the seams left out) and in the half-metre raster, anything outside the wanted outlines (shops with the narrow remnants up to 1.2 m beside them, petrol stations with the strip up to the footway, 7 m)"""
import sys,os,gzip,collections,numpy as np,shapely
from shapely import STRtree
import ground_patch as P
A,Z=sys.argv[1:3]; N='road service kerb slabs town tarmac brick gravel lawn rough soil bank concrete'.split(); W=shapely.union_all([w[1].buffer(7.3 if w[3]=='petrol' else 1.22) for w in P.wanted()]); shapely.prepare(W); WR=W.buffer(1.); shapely.prepare(WR)
assert sorted(os.listdir(A))==sorted(os.listdir(Z)); g=np.random.default_rng(1); n=bad=0; tot=collections.Counter()
def kinds(V,T,q):
    tp=shapely.polygons(V[T][:,:,:2]/P.Q); i,t=STRtree(tp).query(shapely.points(q),predicate='intersects'); r=np.full(len(q),99); r[i]=V[T[t,0],2]; return r
for f in sorted(os.listdir(A)):
    a,b=(open(os.path.join(d,f),'rb').read() for d in(A,Z))
    if a==b: continue
    n+=1; cx,cy=map(int,f[:-7].split('_')); a,b=P.read(gzip.decompress(a)),P.read(gzip.decompress(b)); o=np.array([cx*250+125,cy*250+125]); same=a[5]==b[5] and a[7]==b[7] and a[0][11:]==b[0][11:]
    q=g.uniform(-125,125,(60000,2)); ka,kb=kinds(a[1],a[2],q),kinds(b[1],b[2],q); m=np.where(ka!=kb)[0]; tb=shapely.polygons(b[1][b[2]][:,:,:2]/P.Q); st=STRtree(tb); near=lambda i:ka[i] in b[1][b[2][st.query(shapely.Point(q[i]),predicate='dwithin',distance=.01),0],2]; m=np.array([i for i in m if not near(i)],int); w=q[m]+o; out=int((~shapely.contains_xy(W,w[:,0],w[:,1])).sum()); c=collections.Counter(zip(ka[m].tolist(),kb[m].tolist()))
    for k in(0,1,2): out+=sum(v for x,v in c.items() if k in x)
    j,i=np.nonzero(a[6].reshape(500,500)!=b[6].reshape(500,500)); ro=int((~shapely.contains_xy(WR,cx*250+(i+.5)/2,cy*250+(j+.5)/2)).sum())
    fl=lambda r:sum(np.hypot(*(r[1][r[3][0::2],:2]-r[1][r[3][1::2],:2]).T))/P.Q
    ok=same and out==0 and ro==0 and abs(fl(a)-fl(b))<.5; bad+=not ok
    for k,v in c.items(): tot[k]+=v*62500/60000
    print('%-7s %s m2: %s; raster %d m2%s'%(f[:-7],round(len(m)*62500/60000),', '.join('%s to %s %d'%(N[x] if x<13 else x,N[y] if y<13 else y,round(v*62500/60000)) for (x,y),v in c.most_common()),len(i)/4,'' if ok else '  PROBLEM markings/water/shading same %s, outside %d places, raster outside %d, kerb faces %.1f to %.1f m'%(same,out,ro,fl(a),fl(b))),flush=True)
print(n,'cells changed, ',bad,'with a problem;',', '.join('%s to %s %d'%(N[x] if x<13 else x,N[y] if y<13 else y,v) for (x,y),v in tot.most_common()))

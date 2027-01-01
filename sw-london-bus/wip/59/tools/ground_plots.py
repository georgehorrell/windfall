"""ground_plots.py TREE OUT.json: front plots of houses (last item of a body in game/data/buildings) whose far edge lies on the carriageway of the baked ground; run after every moved kerb"""
import json,gzip,glob,math,struct,sys,os,numpy as np
from shapely.geometry import LineString
T=sys.argv[1]; R={}
def kind(x,y):
    k=(math.floor(x/250),math.floor(y/250))
    if k not in R:
        p=f'{T}/game/data/ground/{k[0]}_{k[1]}.bin.gz'
        if not os.path.exists(p): R[k]=None
        else: b=gzip.open(p).read(); nw=struct.unpack_from('<11I',b)[9]; R[k]=np.frombuffer(b[len(b)-nw-250000:len(b)-nw],'u1').reshape(500,500)
    r=R[k]; return 99 if r is None else int(r[int((y-k[1]*250)*2),int((x-k[0]*250)*2)])
D=json.load(gzip.open(T+'/game/data/drives.json.gz')); L={q:LineString(np.array(D[q]['line'],float).reshape(-1,2)/10) for q in D}; O={}
for f in sorted(glob.glob(T+'/game/data/buildings/*.json.gz')):
    c=os.path.basename(f)[:-8]
    if 'fronts' in c: continue
    cx,cy=[int(v)*250 for v in c.split('_')]
    for i,b in enumerate(json.load(gzip.open(f)).get('b',[])):
        if len(b)<18 or not b[17]: continue
        pl=b[17]; d=pl[0]/10
        if d<1: continue
        WW=[w for w in b[10] if isinstance(w,list)] if isinstance(b[10],list) else []
        fi=b[16].get('fi') if isinstance(b[16],dict) else None
        W=[WW[fi]] if fi is not None and fi<len(WW) else [w for w in WW if w[4]==4] or [w for w in WW if w[4]==3]
        if not W: continue
        best=[]
        for w in W:
            a=np.array(w[:2])/10+[cx,cy]; e=np.array(w[2:4])/10+[cx,cy]; l=math.dist(a,e)
            if l<3: continue
            u=(e-a)/l; n=np.array([u[1],-u[0]]); N=max(2,int(l/.5)); q=[a+u*l*(j+.5)/N+n*(d-.25) for j in range(N)]; best.append((l,sum(kind(*p)<=1 for p in q)/N,a+u*l/2+n*d))
        if not best: continue
        l,r,m=max(best,key=lambda t:t[0]); 
        if r>.1: p=LineString([m,m+[.01,0]]); dd,q=min((L[q].distance(p),q) for q in L); O[c,i]=(round(r,2),d,pl[2:4],q,round(L[q].project(p.centroid)),round(dd,1),m.round(1).tolist())
json.dump({f'{k[0]}:{k[1]}':v for k,v in O.items()},open(sys.argv[2],'w')); print(len(O))

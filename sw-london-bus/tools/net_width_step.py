"""python3 tools/net_width_step.py OLD_TABLE x y radius [33] : a change of tools/net_width_data.py carried into a finished net, without running net_width.py again.
OLD_TABLE is the file as it was when the net was made. Everything within the circle moves by the difference between the two tables; net_beside.py, nature_stops.py and ground_bake.py follow."""
import json,gzip,glob,math,os,sys,importlib.util
import numpy as np
from shapely.geometry import LineString
import net_width as W
ROOT=W.ROOT; old,X0,Y0,R=sys.argv[1],*map(float,sys.argv[2:5])
def table(f): s=importlib.util.spec_from_file_location('t',f); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
new=W.M; W.M=table(old); A=W.Shift(); W.M=new; B=W.Shift(); REF=1 if '33' in sys.argv[5:] else 0; ra,rb=A.R[REF],B.R[REF]      # the R68's rows, or with a last argument 33 the 33's
CH=np.zeros(ra.n,bool)      # where the two tables differ at all
for u,v in((ra.d,rb.d),(ra.a[None],rb.a[None]),(ra.b[None],rb.b[None])): CH|=(np.abs(u-v)>1e-4).any(0)
CH=np.convolve(CH,np.ones(3),'same')>0; from shapely.geometry import MultiLineString; import shapely; _i=np.where(np.diff(np.r_[0,CH.astype(int),0]))[0]; NEAR=shapely.union_all([LineString(ra.P[a:max(b,a+2)]) for a,b in zip(_i[::2],_i[1::2])]).buffer(15); shapely.prepare(NEAR)
rd=lambda f:json.load(gzip.open(f))
def wr(f,o):
    with open(f,'wb') as h: h.write(gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0))
def move(p):
    p=np.array(p,float)
    if math.hypot(p[0]-X0,p[1]-Y0)>R: return p
    from shapely.geometry import Point
    q=Point(p)
    if not shapely.intersects_xy(NEAR,*p) or ra.L.distance(q)>14: return p
    i=float(np.interp(ra.L.project(q),ra.arc,np.arange(ra.n))); k=min(int(i),ra.n-2); f=i-k; c=ra.P[k]*(1-f)+ra.P[k+1]*f; n=ra.N[k]*(1-f)+ra.N[k+1]*f; n/=np.hypot(*n); o=(p-c)@n
    t=np.arange(max(-14,o-4),min(14,o+4)+.01,.2); v=t+np.array([A.val(ra,i,z) for z in t]); u=float(np.interp(o,np.maximum.accumulate(v),t)); return p+n*(B.val(rb,i,u)-A.val(ra,i,u))
def curve(P,step):
    g=LineString(P); q=np.array(g.segmentize(step).coords); n=np.array([move(p) for p in q])
    if np.abs(n-q).max()<.02: return None
    u=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]; v=np.r_[0,np.cumsum(np.hypot(*np.diff(n,axis=0).T))]
    had={(round(p[0],3),round(p[1],3)) for p in P}; m=np.abs(n-q).max(1)>.005; k=[m[max(0,j-1):j+2].any() or (round(p[0],3),round(p[1],3)) in had for j,p in enumerate(q)]; return n[k],lambda s:float(np.interp(s,u,v)),v[-1]-u[-1]      # new points only where something moved
G=ROOT+'/game/data/'; D,ix=rd(G+'drives.json.gz'),rd(G+'net/index.json.gz'); dm=lambda v:int(round(v*10)); cnt={}
def count(k,n=1): cnt[k]=cnt.get(k,0)+n
for id,d in D.items():
    e=curve(np.array(d['line'],float).reshape(-1,2)/10,2.5)
    if not e: continue
    n,s,more=e; t=lambda x:dm(s(x/10)); L0=len(d['line']); d['line']=[dm(v) for p in n for v in p]; d['stops']=[t(x) for x in d['stops']]; d['limit']=[[t(x),v] for x,v in d['limit']]; r=ix['routes'][id]
    for k in('stops','sig','cross'):
        for x in r[k]: x[0]=t(x[0])
    print('line of',id,'longer by %.2f m'%more); count('lines')
def pt(a,i,k):
    m=move(a[i:i+2])
    if abs(m-np.array(a[i:i+2],float)).max()>.01: a[i],a[i+1]=round(float(m[0]),2),round(float(m[1]),2); count(k)
for p in ix['poles']:
    for i in(3,6,8): pt(p,i,'poles')
for c in ix['crossings']: pt(c,0,'crossings')
for S in ix['signals']:
    pt(S,1,'signals'); [pt(h,0,'signals') for h in S[8]]; [pt(q,0,'signals') for q in S[9]]
for f in glob.glob(G+'net/t_*.json.gz'):
    t=rd(f); b=json.dumps(t)
    for l in t['lanes']:
        P=np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10; e=curve(P,5.)
        for q in l[9] or []:
            if len(q)>4 and q[4]:
                c=np.cumsum(np.array(q[4],float).reshape(-1,2),axis=0)/100; n=np.array([move(p) for p in c])
                if np.abs(n-c).max()>.01: z=np.round(n*100).astype(int); q[4]=[int(v) for v in np.r_[z[:1],np.diff(z,axis=0)].ravel()]
        if not e: continue
        n,s,_=e; z=np.round(n*10).astype(int); z=z[np.r_[True,np.any(np.diff(z,axis=0)!=0,axis=1)]]; l[8]=[int(v) for v in np.r_[z[:1],np.diff(z,axis=0)].ravel()]; count('lanes')
        for k in(10,11,12):
            for q in l[k] or []: q[-1]=dm(s(q[-1]/10))
    for _,_,L in t['furn']:
        for a in L: pt(a,1,'things')
    for _,_,L in t['park']:
        for a in L:
            z=move((a[0]/10,a[1]/10)); z=[dm(z[0]),dm(z[1])]
            if z!=a[:2]: a[:2]=z; count('cars')
    if json.dumps(t)!=b: wr(f,t)
wr(G+'drives.json.gz',D); wr(G+'net/index.json.gz',ix); print(cnt)

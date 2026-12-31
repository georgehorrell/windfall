"""net_taxi.py: Kew Road, taxi bay (R68-in 11,107-11,130 right): the lines and lanes towards Richmond's centre keep .35 m further from the bay, so that cabs fit in it (photo of 2021: three cabs, clear of the traffic). Run once, after net_width_step.py."""
import json,gzip,os,sys,numpy as np
from shapely.geometry import LineString,Point
G=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'game/data/'); F='net/t_1_3.json.gz'
rd=lambda f:json.load(gzip.open(G+f))
def wr(f,o): b=gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.remove(G+f); open(G+f,'wb').write(b)
D,t=rd('drives.json.gz'),rd(F); L=LineString(np.array(D['R68-in']['line'],float).reshape(-1,2)/10); K=[11096,11110,11126,11138]; BY=.35
sm=lambda x:x*x*(3-2*x)
def move(P):
    """points of a line; None if it isn't one coming the other way here"""
    g=LineString(P); s=[L.project(Point(p)) for p in P]
    if max(s)<K[0] or min(s)>K[3]: return None
    if L.interpolate((K[1]+K[2])/2).distance(g)>9 or s[0]<s[-1]: return None
    u=[g.project(Point(p)) for p in P]; u=sorted(set(np.round(u+[v for v in np.arange(0,g.length,3.) if K[0]-3<L.project(g.interpolate(v))<K[3]+3],3))); o=[]
    for v in u:
        p=g.interpolate(v); a=L.project(p); d=L.distance(p); w=sm(np.clip((a-K[0])/(K[1]-K[0]),0,1))*(1-sm(np.clip((a-K[2])/(K[3]-K[2]),0,1)))
        if not 2.5<d<10: w=0
        q=L.interpolate(a); k=BY*w/max(d,1); o.append((p.x+(q.x-p.x)*k,p.y+(q.y-p.y)*k))
    return np.array(o) if np.abs(np.array(o)-np.array([g.interpolate(v).coords[0] for v in u])).max()>.02 else None
for r,d in D.items():
    P=np.array(d['line'],float).reshape(-1,2)/10; e=np.array([L.project(Point(p)) for p in P]); i=np.where((e>K[0]-15)&(e<K[3]+15)&(np.array([L.distance(Point(p)) for p in P])<10))[0]
    if len(i)<3 or np.ptp(i)!=len(i)-1: continue
    n=move(P[i[0]:i[-1]+1])
    if n is not None: d['line']=[int(round(v*10)) for p in np.r_[P[:i[0]],n,P[i[-1]+1:]] for v in p]; print(r,'moved, longer by %.3f m'%(LineString(n).length-LineString(P[i[0]:i[-1]+1]).length))
for l in t['lanes']:
    P=np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10
    if len(P)<2: continue
    n=move(P)
    if n is not None: z=np.round(n*10).astype(int); l[8]=[int(v) for v in np.r_[z[:1],np.diff(z,axis=0)].ravel()]; print('lane',l[0])
wr('drives.json.gz',D); wr(F,t)

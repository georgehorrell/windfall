"""net_apart.py: lanes that run under 3.2 m from the line of an R68, 33 or 285 coming the other way move towards their own kerb, as far as the road has room: 1.35 m from the lane to the kerb, .45 m beside a car parked there, 2.9 m to a lane beside it, half a metre at most.
Before that, oncoming vans met the bus's mirror (285-in 6,008, 33-in 10,660). Lists what has no room. Late step on the net, after all others and the kerbs: python3 tools/net_apart.py [--dry]"""
import sys,json,gzip,glob,math,os,collections,numpy as np,shapely
from shapely.geometry import LineString,Point,Polygon
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0,ROOT+'/tools')
from net_common import World,save
from net_drives import road,junctions
WANT,KERB,SIDE,MIN,MOST=3.2,1.35,2.9,.06,.5; DRY='--dry' in sys.argv
IX=ROOT+'/game/data/net/index.json.gz'; ix=json.load(gzip.open(IX))
if ix.get('apart') and not DRY: sys.exit('already done')      # the net is made again before this step, tools/net_*.py
W=World(); junctions(W); D=json.load(gzip.open(ROOT+'/game/data/drives.json.gz')); F={f:json.load(gzip.open(f)) for f in sorted(glob.glob(ROOT+'/game/data/net/t_*.json.gz'))}
L={l[0]:l for t in F.values() for l in t['lanes']}; P0={i:np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10 for i,l in L.items()}; G={i:LineString(p) for i,p in P0.items() if len(p)>1}; ids=list(G); T=shapely.STRtree([G[i] for i in ids])
cars=[]
for t in F.values():
    for _,_,S in t['park']:
        for x,y,h,_,n in S: c,s=math.cos(h),math.sin(h); cars.append(Polygon([(x/10+c*a-s*b,y/10+s*a+c*b) for a,b in((n/20,.9),(-n/20,.9),(-n/20,-.9),(n/20,-.9))]))
TC=shapely.STRtree(cars); BUS={r:LineString(np.array(D[r]['line'],float).reshape(-1,2)/10) for r in('R68-in','R68-out','33-in','33-out','285-in','285-out')}
def sample(g):
    n=max(1,int(math.ceil(g.length/2))); return np.linspace(0,g.length,n+1)
def head(g,u): a,b=g.interpolate(max(0,u-1.5)),g.interpolate(min(g.length,u+1.5)); return math.atan2(b.y-a.y,b.x-a.x)
def look(i):
    """per sample: metres wanted to the left, metres of room, smallest distance to a bus line and which"""
    g=G[i]; out=[]
    for u in sample(g):
        p=g.interpolate(u); h=head(g,u); n=(-math.sin(h),math.cos(h)); need=0; best=(9,'',0)
        for r,B in BUS.items():
            if B.distance(p)>3.6: continue
            s=B.project(p); q=B.interpolate(s); d=p.distance(q)
            if d<1.8 or math.cos(head(B,s)-h)>-.95 or (p.x-q.x)*n[0]+(p.y-q.y)*n[1]<1.5: continue      # the bus comes towards it, on its right
            need=max(need,WANT-d); best=min(best,(d,r,s))
        room=0
        if 1:
            ray=LineString([(p.x,p.y),(p.x+n[0]*8,p.y+n[1]*8)]); R=road(W,(p.x-9,p.y-9,p.x+9,p.y+9)); m=ray.difference(R); room=(p.distance(m) if not m.is_empty else 8.)-KERB
            for k in TC.query(ray,'intersects'): room=min(room,p.distance(cars[k].intersection(ray))-1.-.45)
            for k in T.query(ray,'intersects'):
                if ids[k]==i: continue
                x=ray.intersection(G[ids[k]]); d=p.distance(x)
                if d>.3 and math.cos(head(G[ids[k]],G[ids[k]].project(x if x.geom_type=='Point' else Point(x.representative_point())))-h)>.9: room=min(room,d-SIDE)
        out.append((need,max(0,room),*best,n))
    return out
near=set()
for B in BUS.values():
    for k in T.query(B.buffer(3.6),'intersects'): near.add(ids[k])
SH={}; NOT=[]
for i in sorted(near):
    o=look(i); need=np.array([x[0] for x in o]); 
    if need.max()<MIN: continue
    w=lambda a,f,k=4:np.array([f(a[max(0,j-k):j+k+1]) for j in range(len(a))]); room=np.array([x[1] for x in o]); v=np.minimum(w(need,np.max),w(room,np.min)); v=w(v,np.mean,2); v=np.minimum(v,w(room,np.min,2))
    v=np.minimum(v,MOST); SH[i]=np.array([x[5] for x in o])*v[:,None]; left=need-v
    k=0; bad=[j for j in range(len(o)) if left[j]>.05 and o[j][0]>0]
    while k<len(bad):
        e=k
        while e+1<len(bad) and bad[e+1]-bad[e]<=6: e+=1
        g=bad[k:e+1]; j=max(g,key=lambda j:left[j]); q=G[i].interpolate(sample(G[i])[j]); NOT.append((o[j][3],round(min(o[a][4] for a in g if o[a][3]==o[j][3])),round(max(o[a][4] for a in g if o[a][3]==o[j][3])),i,round(o[j][2],2),round(o[j][2]+v[j],2),round(o[j][1]+KERB,2),round(q.x),round(q.y))); k=e+1
# joints: the end of a lane and the beginnings of those it leads to move together
par={}
def find(a):
    while par.setdefault(a,a)!=a: a=par[a]
    return a
for i,l in L.items():
    for n in l[9] or []:
        if n[0] in G and i in G: par[find((i,1))]=find((n[0],0))
J=collections.defaultdict(list)
for i in SH:
    for e in(0,1): J[find((i,e))].append(SH[i][-e])
J={k:max(v,key=lambda q:np.hypot(*q)) for k,v in J.items()}; moved=0; top=0; BIG={}
def taper(s,g,u,a,b):
    """the same shifts, but a at the beginning and b at the end, blended in over 14 m"""
    t=min(14.,g.length/2+.01); p,q=np.clip(1-u/t,0,1)[:,None],np.clip(1-(g.length-u)/t,0,1)[:,None]; return s*(1-p)*(1-q)+a*p+b*q
Z=np.zeros(2); ALL={}
for i in L:
    if i not in G: continue
    a,b=J.get(find((i,0))),J.get(find((i,1))); s=SH.get(i)
    if s is None and a is None and b is None: continue
    g=G[i]; u=sample(g); s=np.zeros((len(u),2)) if s is None else s; s=taper(s,g,u,s[0] if a is None else a,s[-1] if b is None else b)
    ALL[i]=s
LN={}; ALLB=[LineString(np.array(v['line'],float).reshape(-1,2)/10) for v in D.values()]
def hold(i):
    """never nearer to a kerb than 1.2 m, or than before; nor nearer to any bus line; at most .3 m off one it carries itself. True if something had to give"""
    g=G[i]; s=ALL[i]; u=sample(g); cut=False
    if i not in LN: LN[i]=[(lambda p:(p,(lambda R:(R,p.distance(R)))(road(W,(p.x-5,p.y-5,p.x+5,p.y+5)).boundary),[(B,B.distance(p)) for B in ALLB if B.distance(p)<4.2]))(g.interpolate(x)) for x in u]
    for j,(p,(R,d0),ln) in enumerate(LN[i]):
        if np.hypot(*s[j])<.01: continue
        for f in(1,.75,.5,.25,0):
            q=Point(p.x+s[j,0]*f,p.y+s[j,1]*f)
            if q.distance(R)>=min(d0,1.2)-.01 and all(B.distance(q)>=d-.02 if d>.6 else B.distance(q)<=max(d,.3) for B,d in ln): break
        if f<1:
            cut=True; s[j]*=f
            if u[j]<14.: s[0]*=.5                              # the joint beside it gives as well, or the blending brings it back
            if g.length-u[j]<14.: s[-1]*=.5
    return cut
for _ in range(40):
    cut=sum([hold(i) for i in ALL]); E=collections.defaultdict(list)                              # what all at a joint can do
    for i,s in ALL.items():
        for e in(0,1): E[find((i,e))].append(s[-e])
    E={k:min(v,key=lambda q:np.hypot(*q)) for k,v in E.items()}
    for (i,e) in list(par):
        if i not in ALL: E[find((i,e))]=Z
    far=0
    for i,s in ALL.items():
        n=taper(s,G[i],sample(G[i]),E[find((i,0))],E[find((i,1))]); far=max(far,np.hypot(*(n-s).T).max()); ALL[i]=n
    print('round',_,cut,'held back',round(float(far),3))
    if not cut and far<.01: break
for i,s in ALL.items():
    l=L[i]; g=G[i]; u=sample(g); s=taper(s,g,u,E[find((i,0))],E[find((i,1))])
    if np.hypot(*s.T).max()<MIN: continue
    k=np.array(sorted(set(u)|{g.project(Point(q)) for q in P0[i]})); k=np.array([x for j,x in enumerate(k) if j in(0,len(k)-1) or x-k[j-1]>.3 and g.length-x>.3]); Q=np.array([g.interpolate(x).coords[0] for x in k])+np.stack([np.interp(k,u,s[:,c]) for c in(0,1)],1)
    Q=np.round(Q*10).astype(int); keep=[0]+[j for j in range(1,len(Q)) if (Q[j]!=Q[j-1]).any()]; Q=Q[keep]; k=k[keep]; U=np.r_[0,np.cumsum(np.hypot(*np.diff(Q/10,axis=0).T))]
    l[8]=[int(v) for v in np.r_[Q[:1],np.diff(Q,axis=0)].ravel()]
    for f,c in((10,2),(11,1),(12,1)):
        if len(l)>f and l[f]:
            for x in l[f]: x[c]=int(round(np.interp(x[c]/10,k,U)*10))
    BIG[i]=(round(float(np.hypot(*s.T).max()),2),*[round(float(x),1) for x in P0[i].mean(0)]); moved+=1; top=max(top,np.hypot(*s.T).max())
ends=lambda i:(lambda q:(q[0]-P0[i][0],q[-1]-P0[i][-1]))(np.cumsum(np.array(L[i][8],float).reshape(-1,2),axis=0)/10)
for i,l in L.items():                                        # turns drawn by hand go along, centimetres
    for n in l[9] or []:
        if len(n)>4 and n[4] and n[0] in L:
            a,b=ends(i)[1],ends(n[0])[0]
            if np.hypot(*a)<.02 and np.hypot(*b)<.02: continue
            q=np.cumsum(np.array(n[4],float).reshape(-1,2),axis=0); c=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]; c/=max(1,c[-1]); q=np.round(q+100*(a*(1-c)[:,None]+b*c[:,None])); n[4]=[int(v) for v in np.r_[q[:1],np.diff(q,axis=0)].ravel()]
if not DRY:
    for f,t in F.items(): save(f,t)
    ix['apart']=1; save(IX,ix)
json.dump({str(i):v for i,v in BIG.items()},open('/tmp/claude-0/s/457095916408/scratchpad/ground/nx/apart.json','w')) if DRY else 0
print(f'{moved} lanes moved, up to {top:.2f} m'); NOT.sort(key=lambda t:t[5])
for n in NOT: print('NO ROOM',n[0],f'{n[1]}-{n[2]}','lane',n[3],'was',n[4],'now',n[5],'kerb',n[6],(n[7],n[8]))

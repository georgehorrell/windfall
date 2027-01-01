"""net_rocks.py: the signalled crossing over Rocks Lane at Upper Richmond Road, on the long island (Mapillary 1520738213105339, 1268315245321339).
Two halves on the pedestrian stage the junction already has; the stop line of Rocks Lane (lane 70, signal 45, group 1) goes 13 m back, before the crossing, and the near signal with it. Last step on the net; a second run does nothing.
The crossing's own place follows the blisters in ground_places.BLISTER; the width of 3 m and the heads on the footways are estimates."""
import json,gzip,math,os
import numpy as np
from shapely.geometry import LineString,Point
G=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'game/data/net/')
rd=lambda f:json.load(gzip.open(G+f))
def wr(f,o):
    b=gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.path.exists(G+f) and os.remove(G+f); open(G+f,'wb').write(b)
SIG,C,H,BACK=45,(6006.75,3933.25),.95,13.
fw=np.array([math.cos(H),math.sin(H)]); lf=np.array([-fw[1],fw[0]]); P=lambda u,v:np.array(C)+fw*u+lf*v
r2=lambda v:round(float(v),2); wrap=lambda a:(a+math.pi)%(2*math.pi)-math.pi
# v, across the road from the middle of the blisters: kerb -7.0, island -1.5 to .9, kerb 6.2
IN,OUT=(-7.,-1.5),(.9,6.2)
ix=rd('index.json.gz'); X=ix['crossings']; S=ix['signals'][SIG]; assert S[0]=='Upper Richmond Road / Rocks Lane' and S[5]==1
if any(c[6]==SIG for c in X): print('already there'); raise SystemExit
D=json.load(gzip.open(os.path.join(G,'../drives.json.gz')))
k0=len(X); mid=[]
for (a,b),h in((IN,wrap(H+math.pi)),(OUT,H)):
    c=P(0,(a+b)/2); mid.append(c); X.append([r2(c[0]),r2(c[1]),r2(h),3.0,round(b-a,1),1,SIG])
tiles={f:rd(f) for f in('t_6_3.json.gz','t_6_4.json.gz')}
lane=lambda i:next((f,l) for f,t in tiles.items() for l in t['lanes'] if l[0]==i)
geo=lambda l:LineString(np.cumsum(np.array(l[8],float).reshape(-1,2),0)/10)
# the way in: stop line and crossing; the way out: the crossing alone
l=lane(70)[1]; g=geo(l); e=next(e for e in l[10] if e[0]==SIG); assert e[2]==2900; e[2]-=round(BACK*10); sx=g.project(Point(mid[0])); assert g.distance(Point(mid[0]))<2.6 and 3<sx-e[2]/10<6,(sx,e)
l[11]=sorted((l[11] or [])+[[k0,round(sx*10)]],key=lambda q:q[1])
o=lane(69)[1]; go=geo(o); so=go.project(Point(mid[1])); assert go.distance(Point(mid[1]))<2.6; o[11]=sorted((o[11] or [])+[[k0+1,round(so*10)]],key=lambda q:q[1])
w=min(S[9],key=lambda w:math.dist(w[:2],(6004.38,3925.41))); assert w[3]==1; u=(e[2]/10-sx)*-1; n=P(u,(IN[0]+IN[1])/2); w[0],w[1],w[2],w[4]=r2(n[0]),r2(n[1]),r2(wrap(H+math.pi)),round(IN[1]-IN[0]-.3,1)
# heads
t=tiles['t_6_3.json.gz']; near=P(u-.9,IN[0]-.75)
for f in t['furn']:
    for q in f[2]:
        if q[0]=='signal' and math.dist(q[1:3],(6009.89,3925.89))<.1: q[1],q[2]=r2(near[0]),r2(near[1]); q[4]['ped']=True; moved=1
h=min(S[8],key=lambda q:math.dist(q[:2],(6008.19,3924.19))); assert moved and h[3]==1; h[0],h[1]=r2(near[0]),r2(near[1])
def add(kind,p,h,d):
    cx,cy=int(p[0]//250),int(p[1]//250); f=next((f for f in t['furn'] if f[0]==cx and f[1]==cy),None); q=[kind,r2(p[0]),r2(p[1]),r2(wrap(h)),d]
    t['furn'].append([cx,cy,[q]]) if f is None else f[2].append(q)
L=H+math.pi/2      # across the road, to the left of H
for p,a in((P(-1.9,IN[0]-.6),L),(P(-1.9,-.3),L),(P(1.9,-.3),L+math.pi),(P(1.9,OUT[1]+1.1),L+math.pi)): add('signalped',p,a,{'id':SIG,'group':'p','ph':r2(wrap(a))})
for r,v in ix['routes'].items():
    if not any(q[1]==SIG for q in v['sig']): continue
    L_=LineString(np.array(D[r]['line'],float).reshape(-1,2)/10); i=next((i for i in(0,1) if L_.distance(Point(mid[i]))<2.6 and (np.array(L_.interpolate(L_.project(Point(mid[i]))+1).coords[0])-mid[i])@fw*(-1 if i==0 else 1)>0),None)
    if i is None: print(r,'does not cross'); continue
    s=L_.project(Point(mid[i])); v['cross']=sorted(v['cross']+[[round(s*10),k0+i]],key=lambda q:q[0])
    if i==0:
        q=next(q for q in v['sig'] if q[1]==SIG and q[2]==1); q[0]=round((s-u)*10)
    print(r,'crossing',k0+i,'at',round(s,1),[q for q in v['sig'] if q[1]==SIG])
for f,q in tiles.items(): wr(f,q)
wr('index.json.gz',ix); print('crossings',k0,k0+1,'lane 70',l[10],l[11],'69',o[11],'line',w)

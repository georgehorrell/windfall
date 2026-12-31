"""net_broad.py: Broad Street at Stanley Road, Teddington: the second half of the crossing, beyond the paved island (air photo 2008; photographs of 2014 and 2019), and what stands on the island. Late step on the net, like net_stopback.py; a second run does nothing.
The outline of the island is BROAD in net_kerbs.py. Traffic leaving eastwards stops for people on foot as at Richmond Circus: group x of signal 1."""
import json,gzip,math,os,sys,numpy as np
from shapely.geometry import LineString,Point
G=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'game/data/')
rd=lambda f:json.load(gzip.open(G+f))
def wr(f,o):
    b=gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.path.exists(G+f) and os.remove(G+f); open(G+f,'wb').write(b)
ix,t,D=rd('net/index.json.gz'),rd('net/t_-1_-1.json.gz'),rd('drives.json.gz'); SIG,LANE=1,4624; S=ix['signals'][SIG]; X=ix['crossings']; assert S[0].startswith('Broad Street')
if any(a[3]=='x' for a in S[9]): sys.exit('already done')
r2=lambda v:round(float(v),2); wrap=lambda a:(a+math.pi)%(2*math.pi)-math.pi
l=next(l for l in t['lanes'] if l[0]==LANE); g=LineString(np.cumsum(np.array(l[8],float).reshape(-1,2),0)/10); AT,BACK,N,I=(-636.4,-431.0),3.2,2.3,2.05      # crossing, stop line before it, from the lane to the north kerb and to the island
sx=g.project(Point(AT)); a,b=[np.array(g.interpolate(sx+d).coords[0]) for d in(-1,1)]; h=math.atan2(b[1]-a[1],b[0]-a[0]); lf=np.array([-math.sin(h),math.cos(h)]); fw=np.array([math.cos(h),math.sin(h)]); c=np.array(g.interpolate(sx).coords[0])+lf*(N-I)/2; m=np.array(g.interpolate(sx-BACK).coords[0]); k=len(X)
X.append([r2(c[0]),r2(c[1]),r2(h),3.0,round(N+I,1),1,SIG]); l[10]=[[SIG,'x',round((sx-BACK)*10)]]; l[11]=[[k,round(sx*10)]]; S[9].append([r2(m[0]),r2(m[1]),r2(h),'x',3.7])
F=[]; bk=wrap(h+math.pi)
def add(kind,p,h,o): F.append([kind,r2(p[0]),r2(p[1]),r2(wrap(h)),o])
for p,flag in((m+fw*1.+lf*(N+.75),0),(np.array((-638.75,-432.5)),0)): add('signal',p,bk,{'id':SIG,'group':'x'}); S[8].append([r2(p[0]),r2(p[1]),r2(bk),'x',flag])      # left on the footway, right on the island
for p,q in((c+fw*2.+lf*((N+I)/2+.7),h-math.pi/2),(np.array((-637.2,-433.15)),h+math.pi/2),(np.array((-644.35,-431.55)),-1.85+math.pi)): add('signalped',p,q,{'id':SIG,'group':'p','ph':r2(wrap(q))})      # and the far end of the first half, on the island
add('bollard',(-647.2,-430.35),2.75,{'style':'lit'}); add('bollard',(-635.3,-434.25),-.45,{'style':'lit'})
for x,y in((-641.6,-432.45),(-639.6,-432.95)): add('guardrail',(x,y),-.24-math.pi/2,{'len':2,'style':'green'})
for f in F:
    cx,cy=int(f[1]//250),int(f[2]//250); e=next((e for e in t['furn'] if e[0]==cx and e[1]==cy),None)
    if e is None: t['furn'].append([cx,cy,[f]])
    else: e[2].append(f)
for r,v in ix['routes'].items():
    L=LineString(np.array(D[r]['line'],float).reshape(-1,2)/10); s=[L.project(Point(p)) for p in(m,c)]
    q=np.array(L.interpolate(s[0]+1).coords[0])-np.array(L.interpolate(s[0]-1).coords[0])
    if L.distance(Point(m))<1.7 and q@fw>1.6: v['sig']=sorted(v['sig']+[[round(s[0]*10),SIG,'x']],key=lambda x:x[0]); v['cross']=sorted(v['cross']+[[round(s[1]*10),k]],key=lambda x:x[0]); print(r,'stops at %.1f, crossing %.1f'%tuple(s))
wr('net/index.json.gz',ix); wr('net/t_-1_-1.json.gz',t); print('crossing',k,X[k],'lane',l[10],l[11],'of %.1f m'%g.length)

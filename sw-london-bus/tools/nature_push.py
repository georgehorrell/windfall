"""Shrubs that stand on the edge of a path beside planted ground step back onto the soil instead of being taken out.
python3 tools/nature_push.py [--fix]          before nature_paving.py --fix and nature_slabs.py --fix"""
import json,gzip,glob,os,sys,math,collections,shapely
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));sys.path.insert(0,ROOT+'/tools');import nature_paving_ras as R
from shapely.geometry import LineString
HARD={0,1,2,3,4,5,6,12};SOFT={9,10,11}      # rough grass, soil, bank: not lawn, not gravel
C={f:json.load(gzip.open(f)) for f in sorted(glob.glob(ROOT+'/game/data/nature/*_*.json.gz'))};G=[];near=collections.defaultdict(list);n=0;far=[]
O={f:[int(v)*250 for v in os.path.basename(f)[:-8].split('_')] for f in C}
for f,d in C.items():
    X,Y=O[f]
    for a in d['f']:
        P=[(X+a[i]/10,Y+a[i+1]/10) for i in range(3,len(a)-1,2)]
        if len(P)>1: G.append(LineString(P))
    for a in d['s']: near[int((X+a[0]/10)//2),int((Y+a[1]/10)//2)].append((X+a[0]/10,Y+a[1]/10))
T=shapely.STRtree(G);W=sorted((math.hypot(i,j)*.25,i*.25,j*.25) for i in range(-8,9) for j in range(-8,9) if math.hypot(i,j)<=8)
def place(x,y):
    for r,i,j in W:
        p,q=x+i,y+j
        if R.kind(p,q) not in SOFT or any(R.kind(p+a,q+b) in HARD for a in(-.35,0,.35) for b in(-.35,0,.35)): continue
        if any((p-u)**2+(q-v)**2<.2 for a in(-1,0,1) for b in(-1,0,1) for u,v in near[int(p//2)+a,int(q//2)+b] if (u,v)!=(x,y)): continue
        if len(T.query(LineString([(x,y),(p,q)]),'dwithin',.3)): return None
        return p,q
for f,d in C.items():
    X,Y=O[f];hit=0
    for a in d['s']:
        x,y=X+a[0]/10,Y+a[1]/10
        if sum(R.kind(x+i*.5,y+j*.5) in HARD for i in(-1,0,1) for j in(-1,0,1))<6 or R.kind(x,y) not in HARD: continue
        q=place(x,y)
        if q is None: continue
        u,v=round((q[0]-X)*10),round((q[1]-Y)*10)
        if not (0<=u<2500 and 0<=v<2500): continue
        near[int((X+u/10)//2),int((Y+v/10)//2)].append((X+u/10,Y+v/10));a[0],a[1]=u,v;n+=1;hit=1;far.append(math.dist((x,y),q))
    if hit and '--fix' in sys.argv: b=gzip.compress(json.dumps(d,separators=(',',':')).encode(),9,mtime=0);os.unlink(f);open(f,'wb').write(b)
far.sort();print('shrubs back onto the soil',n,'moved' if '--fix' in sys.argv else '',f'| middle {far[len(far)//2]:.1f} m, most {far[-1]:.1f} m' if far else '')

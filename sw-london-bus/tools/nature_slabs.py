"""Within 16 m of the two routes a shrub on slabs stays only as a border close behind a wall, hedge or fence (1 m). python3 tools/nature_slabs.py [--fix]     after nature_paving.py --fix"""
import json,gzip,glob,os,sys,shapely
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));sys.path.insert(0,ROOT+'/tools');import nature_paving_ras as R
from shapely.geometry import LineString,Point
BED = {(round(a[0], 1), round(a[1], 1)) for h in json.load(open(ROOT + '/tools/survey/nature_hand.json')) if 'bed' in h['note'] for L, a in h['new'] if L == 's'}      # planted by hand in beds that photographs show, whatever the ground map says
D=json.load(gzip.open(ROOT+'/game/data/drives.json.gz'));Z=shapely.union_all([LineString([(v[i]/10,v[i+1]/10) for i in range(0,len(v)-1,2)]).buffer(16) for v in (D[k]['line'] for k in D)]);shapely.prepare(Z);n=stay=0;C={}
for f in glob.glob(ROOT+'/game/data/nature/*_*.json.gz'): C[f]=json.load(gzip.open(f))
G=[]
for f,d in C.items():
    X,Y=[int(v)*250 for v in os.path.basename(f)[:-8].split('_')]
    for a in d['f']:
        P=[(X+a[i]/10,Y+a[i+1]/10) for i in range(3,len(a)-1,2)]
        if len(P)>1: G.append(LineString(P))
T=shapely.STRtree(G);HARD={0,1,2,3,4,5,6,12}
for f,d in C.items():
    X,Y=[int(v)*250 for v in os.path.basename(f)[:-8].split('_')];keep=[]
    for a in d['s']:
        x,y=X+a[0]/10,Y+a[1]/10;p=Point(x,y)
        if Z.contains(p) and (round(x,1),round(y,1)) not in BED and all(R.kind(x+i*.5,y+j*.5) in HARD for i in(-1,0,1) for j in(-1,0,1)):
            if not len(T.query(p,'dwithin',1.)) and all(R.kind(x+i*.5,y+j*.5) in HARD for i in(-2,-1,0,1,2) for j in(-2,-1,0,1,2)): n+=1;continue      # nor within 1 m of soil, gravel or grass
            stay+=1
        keep.append(a)
    if '--fix' in sys.argv and len(keep)<len(d['s']): d['s']=keep;b=gzip.compress(json.dumps(d,separators=(',',':')).encode(),9,mtime=0);os.unlink(f);open(f,'wb').write(b)
print('shrubs in the slabs by the route',n,'removed' if '--fix' in sys.argv else '','| borders behind a wall that stay',stay)

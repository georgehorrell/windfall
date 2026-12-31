"""Puts the streets round Hampton Court station into the finished net. A whole new bake would lose the later steps (rings, crossroads, widths, survey), so net_bake.py runs into a spare folder and only the part south of the bridge is taken over.
usage: python3 tools/net_molesey_lanes.py RAW NET   (RAW = folder of the spare bake; NET = the finished net without these streets, changed in place; game/data/drives.json.gz must already hold the joined bus lines)"""
import sys,json,gzip,glob,os,math
import numpy as np
from shapely.geometry import LineString,Point
RAW,NET=sys.argv[1:3]; ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
rd=lambda f:json.load(gzip.open(f))
def wr(f,d): open(f,'wb').write(gzip.compress(json.dumps(d,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0))
Y=-2990; IN=lambda x,y:y<Y and x<-740                  # furniture and parked cars; lanes go by their number
BR={1284:1276,1285:1277,1286:1278,1287:1279,3146:3138,3147:3139,3148:3140,3149:3141}    # the bridge: raw number -> number in the finished net
pts=lambda l:np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10
A=rd(NET+'/index.json.gz'); B=rd(RAW+'/index.json.gz'); D=rd(ROOT+'/game/data/drives.json.gz')
if any('Riverbank'==n for n in rd(NET+'/t_-1_-4.json.gz')['names']): sys.exit('already in')
T={f[f.rindex('/t_')+3:-8]:rd(f) for f in glob.glob(NET+'/t_*.json.gz')}; R={f[f.rindex('/t_')+3:-8]:rd(f) for f in glob.glob(RAW+'/t_*.json.gz')}
used={l[0] for t in T.values() for l in t['lanes']}; new=[(k,l) for k,t in R.items() for l in t['lanes'] if 8122<=l[0]<8186 and pts(l)[:,1].max()<-2800]; assert len(new)==64
top=max(used)+1; ID=dict(BR); drop={8181}               # a lane up to the buses' own stand: nothing else goes there
for k,l in new:
    if l[0] not in drop: ID[l[0]]=top; top+=1
BUS=[(1284,8179),(8142,8179),(8136,8138),(8138,8136)]   # not for cars: into the bus road, and the bus's own turn round the island
def nxt(l): return [[ID[n[0]],*n[1:]] for n in l[9] or [] if n[0] in ID and (l[0],n[0]) not in BUS]
for k in {k for k,l in new}:
    if k not in T: T[k]={'names':[],'lanes':[],'furn':[],'park':[]}
gone={8128}; T['-1_-4']['lanes']=[l for l in T['-1_-4']['lanes'] if l[0] not in gone]
def name(t,n):
    if n not in t['names']: t['names'].append(n)
    return t['names'].index(n)
C2=len(A['crossings']); S2=len(A['signals'])
for k,l in new:
    if l[0] in drop: continue
    q=list(l); q[0]=ID[l[0]]; q[1]=name(T[k],R[k]['names'][l[1]] or 'Hampton Court Way'); q[6]=ID.get(l[6],-1); q[7]=ID.get(l[7],-1); q[9]=nxt(l); T[k]['lanes'].append(q)
    if l[0] in(8135,8136):                              # the second half of the crossing, over the lanes out of London
        L=LineString(pts(l)); s=L.project(Point(-879.1,-3053.3) if l[0]==8135 else Point(-880.6,-3053.)); q[10]=[[S2,0,round((s-3.2)*10)]]; q[11]=[[C2,round(s*10)]]
for old,n in BR.items():
    src=next(l for t in R.values() for l in t['lanes'] if l[0]==old); dst=next(l for t in T.values() for l in t['lanes'] if l[0]==n)
    if old in(1284,1285): dst[9]=nxt(src)               # over the bridge towards the station
    if old in(1284,1285,1286,1287):                     # the end of the bridge: the new road's points
        P,Q=pts(dst),pts(src); a,b=(P[:-1],Q[-1:]) if old<1286 else (Q[:1],P[1:]); W=np.round(np.vstack([a,b])*10).astype(int); dst[8]=np.diff(W,axis=0,prepend=[[0,0]]).ravel().tolist()
# signal and crossings
A['signals'][64]=B['signals'][64]; A['signals'][64][0]='Hampton Court Way crossing'
for i in(101,102): A['crossings'][i]=B['crossings'][i]
h=A['crossings'][102][2]+math.pi; h=math.remainder(h,2*math.pi); c,s=math.cos(h),math.sin(h); x,y=-879.0,-3053.3; w=6.6
A['crossings'].append([x,y,round(h,2),3.0,w,1,S2]); face=round(math.remainder(h+math.pi,2*math.pi),2); at=lambda a,b:[round(x+c*a-s*b,2),round(y+s*a+c*b,2)]
heads=[[*at(-1.9,w/2+.55),face,0,1],[*at(-1.9,-w/2-.55),face,0,2]]
A['signals'].append(['Hampton Court Way crossing',x,y,'crossing',1,1,[30],A['signals'][64][7],heads,[[*at(-3.2,0),round(h,2),0,w]]])
# the stop
i=next(i for i,p in enumerate(A['poles']) if p[0]=='-8634_-30397'); A['poles'][i]=next(p for p in B['poles'] if p[0]=='-8634_-30397'); pole=A['poles'][i]
for id in('R68-in','R68-out'):
    L=LineString(np.array(D[id]['line'],float).reshape(-1,2)/10); r=A['routes'][id]; half=(lambda s:s<200) if id=='R68-in' else (lambda s:s>L.length-200)
    e=lambda x,y,far:round(L.project(Point(x,y))*10) if L.distance(Point(x,y))<far else None
    print(id,'before',r['sig'][:1],r['cross'][:2],r['stops'][:1],r['cross'][-1:],r['stops'][-1:])
    if id=='R68-in':
        r['stops'][0][0]=e(pole[3],pole[4],6)
        q=[z for z in r['sig'] if z[1]!=64]; r['sig']=[[e(*A['signals'][64][9][0][:2],5),64,0]]+q
        q=[z for z in r['cross'] if z[1] not in(101,102)]; r['cross']=[[e(*A['crossings'][101][:2],4),101],[e(*A['crossings'][102][:2],5),102]]+q
    else:
        r['stops'][-1][0]=e(pole[3],pole[4],6); q=[z for z in r['cross'] if z[1]!=101]; v=e(*A['crossings'][101][:2],4); r['cross']=q+[[v,101]]
    print(id,'now   ',r['sig'][:1],r['cross'][:2],r['stops'][:1],r['cross'][-1:],r['stops'][-1:],'length',round(L.length,1))
# furniture and parked cars
cell=lambda t,kind,q:next((c for c in t[kind] if c[:2]==q),None)
for k,t in R.items():
    if k not in('-1_-3','-1_-4','-2_-3','-2_-4'): continue
    for kind,pos in(('furn',lambda r:(r[1],r[2])),('park',lambda r:(r[0]/10,r[1]/10))):
        for c in t[kind]:
            n=[r for r in c[2] if IN(*pos(r)) and r[0]!='signalped']; m=cell(T[k],kind,c[:2])
            if m is None:
                if not n: continue
                m=[*c[:2],[]]; T[k][kind].append(m)
            stay=[r for r in m[2] if not IN(*pos(r)) or kind=='furn' and len(r)>4 and r[4].get('sv')]
            for r in n:
                if r[0]=='nameplate': r[4].update(code='KT8',borough='Elmbridge Borough Council')
            m[2]=stay+n
F=cell(T['-1_-4'],'furn',[-4,-13])[2]
for j,q in enumerate(heads): F.append(['signal',q[0],q[1],q[2],{'id':S2,'group':0,**({'ped':True} if j==0 else {'far':True})}])
ISL=LineString([(-866.1,-3016),(-867.3,-3020),(-868.5,-3025),(-870,-3030),(-872.2,-3035),(-872.7,-3041)])      # guard rails along the island beside the bus road, a no-entry sign and the board for Walton (frames of 2 July 2026)
for u in np.arange(1,ISL.length-.9,2.0):
    a,b=ISL.interpolate(u-.9),ISL.interpolate(u+.9); m=ISL.interpolate(u); F.append(['guardrail',round(m.x,2),round(m.y,2),round(math.atan2(b.y-a.y,b.x-a.x)+math.pi/2,2),{'len':2,'sv':1}])
F.append(['sign',-858.6,-3006.6,1.35,{'type':'noentry','sv':1}]); F.append(['dirsign',-865.8,-3014.4,1.2,{'lines':[['Walton A3050','r']],'ref':'A309','style':'local','sv':1}])
for k,t in T.items():
    t['names']=t['names']; wr(NET+f'/t_{k}.json.gz',t)
A['tiles']=sorted(T); wr(NET+'/index.json.gz',A); ids=[l[0] for t in T.values() for l in t['lanes']]; assert len(ids)==len(set(ids)); s=set(ids); print('lanes',len(ids),'lost next',[(l[0],n[0]) for t in T.values() for l in t['lanes'] for n in l[9] or [] if n[0] not in s],'neighbours',[l[0] for t in T.values() for l in t['lanes'] if (l[6]>=0 and l[6] not in s) or (l[7]>=0 and l[7] not in s)])

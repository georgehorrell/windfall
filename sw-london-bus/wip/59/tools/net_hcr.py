"""net_hcr.py: Hampton Court Road (R68-in 404-860) gets the width of the street on a net whose lanes still lie where the map's default width put them (net_width.py ran before these rows were read). Every lane, line, stop, post, crossing and car goes from its place under the old rows to its place under the new ones; then the R68 towards Richmond leaves the general lane for the bus lane. Late step on the net; a second run does nothing."""
import json,gzip,glob,math,os,sys,numpy as np
from shapely.geometry import LineString,Point
import shapely, shapely.ops, net_width as NW, net_width_data as M
from net_common import World,xy,dm
ROOT=NW.ROOT; G=ROOT+'/game/data/'; rd=lambda f:json.load(gzip.open(f)); r2=lambda v:round(float(v),2)
def wr(f,o):
    b=gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.path.exists(f) and os.remove(f); open(f,'wb').write(b)
ix=rd(G+'net/index.json.gz')
if ix.get('hcr'): sys.exit('already done')
ix['hcr']=1; S0,S1=384.,912.
W=World(); new=W.wd.R[0]; raw=rd(ROOT+'/tools/net_width_ref.json.gz')['R68-in']
old=NW.Ref('R68-in',M.HCR_OLD+[q for q in M.R68 if q[0]>=880],raw); old.clamp(W.btree,W._b); val=W.wd.val; X=np.arange(-26,26.01,.1)
I=np.arange(new.n); g=lambda v,i:float(np.interp(i,I,v))
def where(p):
    q=Point(p)
    if new.L.distance(q)>17: return None
    i=g(I,np.interp(new.L.project(q),new.arc,I)); s=i*2
    if not S0<s<S1: return None
    k=min(int(i),new.n-2); f=i-k; c=new.P[k]*(1-f)+new.P[k+1]*f; n=new.N[k]*(1-f)+new.N[k+1]*f; n=n/np.hypot(*n); return i,(p[0]-c[0])*n[0]+(p[1]-c[1])*n[1],n
_c={}
def delta(i,o,line=False):
    """from the place under the old rows to the one under the new: back to the line the map had, and out again. line: a lane or a bus line, which eases over a longer way than a kerb"""
    k=round(i*4)/4
    if k not in _c: a=np.array([x+val(old,k,x) for x in X]); _c[k]=(np.maximum.accumulate(a),np.array([x+val(new,k,x) for x in X]))
    a,b=_c[k]; d=float(np.interp(o,X,np.interp(X,a,b)-X)) if abs(o)<25 else 0.; return d*float(NW.smooth(min(1,max(0,(i*2-398)/(50 if line else 14))))) if o<0 else d      # the lane towards the bridge runs into the zebra where it always did
def mv(x,y):
    z=where((x,y))
    if not z: return r2(x),r2(y)
    d=delta(*z[:2]); return r2(x+z[2][0]*d),r2(y+z[2][1]*d)
def warp(P,f,step):
    q=np.array(LineString(P).segmentize(step).coords); u=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]; D=np.array([f(p) for p in q])
    if np.abs(D).max()<.02: return None
    for j in(0,1): U=np.arange(0,u[-1]+1,1.); D[:,j]=np.where(np.minimum(u,u[-1]-u)>3,np.interp(u,U,NW.gauss(np.interp(U,u,D[:,j]),16)),D[:,j])
    n=q+D; org={(round(p[0],2),round(p[1],2)) for p in P}; m=np.abs(D).max(1)>.005; k=[m[max(0,j-1):j+2].any() or (round(p[0],2),round(p[1],2)) in org for j,p in enumerate(q)]; v=np.r_[0,np.cumsum(np.hypot(*np.diff(n,axis=0).T))]; return n[k],lambda s:float(np.interp(s,u,v))
def side(p):
    z=where(p); return np.zeros(2) if not z else z[2]*delta(*z[:2],True)
enc=lambda P,m=10:(lambda z:[int(v) for v in np.r_[z[:1],np.diff(z,axis=0)].ravel()])((lambda z:z[np.r_[True,np.any(np.diff(z,axis=0)!=0,axis=1)]])(np.round(np.array(P)*m).astype(int)))
T={f:rd(f) for f in sorted(glob.glob(G+'net/t_*.json.gz'))}; dirty=set(); cnt={}; C=lambda k:cnt.__setitem__(k,cnt.get(k,0)+1)
box=shapely.box(*(new.L.interpolate(NW.LineString(new.P).project(Point(new.P[230]))).buffer(330).bounds))
for f,t in T.items():
    for l in t['lanes']:
        P=np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10
        if not LineString(P).intersects(box): continue
        for q in l[9] or []:
            if len(q)>4 and q[4]:
                c=np.cumsum(np.array(q[4],float).reshape(-1,2),axis=0)/100; n=c+np.array([side(p) for p in c])
                if np.abs(n-c).max()>.01: q[4]=enc(n,100); dirty.add(f)
        e=warp(P,side,5.)
        if not e: continue
        n,s=e; l[8]=enc(n); dirty.add(f); C('lanes')
        if l[10]: l[10]=[[a,b,dm(s(c/10))] for a,b,c in l[10]]
        for k in(11,12):
            if l[k]: l[k]=[[a,dm(s(c/10))] for a,c in l[k]]
    for cx,cy,L in t['furn']:
        for a in L:
            z=mv(a[1],a[2])
            if math.dist(z,a[1:3])>.02: a[1],a[2]=z; C('posts'); dirty.add(f)
    for cx,cy,L in t['park']:
        for a in L:
            if a[3]==2: continue
            z=mv(a[0]/10,a[1]/10)
            if math.dist(z,(a[0]/10,a[1]/10))>.06: a[:2]=[dm(z[0]),dm(z[1])]; C('cars'); dirty.add(f)
POLE={p[0]:where(p[3:5])[0]*2 for p in ix['poles'] if where(p[3:5])}
for c in ix['crossings']:
    z=where(c[:2])
    if z and abs(z[1])<9: print('crossing',round(z[0]*2),c); c[:2]=mv(*c[:2])
for f,t in T.items():      # the bench behind the stop towards Hampton has no room on the narrower footway
    for cx,cy,L in t['furn']:
        n=len(L); L[:]=[a for a in L if not(a[0]=='bench' and math.dist(a[1:3],(-1046.4,-2548.3))<1)]
        if len(L)<n: dirty.add(f)
for S in ix['signals']:
    if where(S[1:3]): print('signal',S[:3])
for p in ix['poles']:
    for k in(3,6,8): p[k:k+2]=mv(*p[k:k+2])
# ---- the lines: the one in with its lane, and in to the kerb at the stop; the one out in the bus lane from its beginning (M.HCR_BUS)
D=rd(G+'drives.json.gz')
for id in('R68-in','R68-out'):
    d=D[id]; P=xy(d['line']); sl=[v for k,v in POLE.items() if any(k==(a[1][0] if isinstance(a[1],list) else a[1]) for a in ix['routes'][id]['stops'])]; print(id,'stops at',sl)
    def f(p):
        z=where(p)
        if not z or abs(z[1])>9: return np.zeros(2)
        i,o,n=z; s=i*2; b=delta(i,o,True)
        if id=='R68-in':
            k=max([float(NW.smooth(min(1,max(0,(44-v)/26)))) if (v:=q-s)>=0 else float(NW.smooth(min(1,max(0,(30+v)/24)))) for q in sl]+[0.]); b=b*(1-k)+(g(new.d[0]-old.d[0],i))*k
        else:
            a,w=zip(*M.HCR_BUS); k=float(NW.smooth(float(np.interp(s,*zip(*M.HCR_ON))))); b=(b if s<600 or s>=M.HCR_ON[-1][0] else -4.95-o)*(1-k)+(-float(np.interp(s,a,w))-o)*k
        return n*b
    G0=LineString(P).length; n,s=warp(P,f,2.5); t=lambda x:dm(s(x/10)); q=Point(n[0]); z=LineString(n); I_=[z.project(new.L.interpolate(float(new.arc[int(v/2)]))) for v in(S0,S1)]; c_=shapely.ops.substring(z,min(I_),max(I_)).simplify(.07).coords; n=[p for p in n if z.project(Point(p))<min(I_)-.5]+list(c_)+[p for p in n if z.project(Point(p))>max(I_)+.5]; d['line']=[dm(v) for p in n for v in p]; d['stops']=[t(x) for x in d['stops']]; d['limit']=[[t(x),v] for x,v in d['limit']]; print('line of',id,'longer by %.2f m'%(s(1e9)-G0))
    for k in('stops','sig','cross'):
        for x in ix['routes'][id][k]: x[0]=t(x[0])
h_,i_,j_,k_=[q for q,_ in M.HCR_ON]; Z=LineString(xy(D['R68-out']['line'])); u_=lambda s:round(Z.project(new.L.interpolate(float(new.arc[int(s/2)]))),1); D['R68-out']['moves']=[[u_(k_),u_(j_),1],[u_(i_),u_(h_),-1]]; print('moves',D['R68-out']['moves'])      # changes of lane, for the indicators: from, to, 1 left, -1 right
wr(G+'drives.json.gz',D); wr(G+'net/index.json.gz',ix)
for f in dirty: wr(f,T[f])
print(cnt,len(dirty),'tiles')

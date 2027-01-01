"""net_refit.py [name...]: stretches of net_width_data.REFIT laid over a net that still lies under the older rows. Each goes once from its place under the old rows to the one under the new: lanes, bus lines of every route, posts, poles, crossings, signals and cars. Late step on the net (after net_hcr.py); a second run does nothing."""
import json,gzip,glob,math,os,sys,numpy as np
from shapely.geometry import LineString,Point
import shapely, shapely.ops, net_width as NW, net_width_data as M
from net_common import World,xy,dm
G=NW.ROOT+'/game/data/'; rd=lambda f:json.load(gzip.open(f)); r2=lambda v:round(float(v),2)
def wr(f,o): b=gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.path.exists(f) and os.remove(f); open(f,'wb').write(b)
ix=rd(G+'net/index.json.gz'); done=ix.setdefault('refit',[]); PL='places' in sys.argv; todo=list(M.REFIT) if PL else [k for k in M.REFIT if k not in done and (k in sys.argv[1:] or len(sys.argv)<2)]
if not todo: sys.exit('already done')
W=World(); val=W.wd.val; raw=rd(NW.ROOT+'/tools/net_width_ref.json.gz'); X=np.arange(-26,26.01,.1); dirty=set(); cnt={}; C=lambda k:cnt.__setitem__(k,cnt.get(k,0)+1)
T={f:rd(f) for f in sorted(glob.glob(G+'net/t_*.json.gz'))}; D=rd(G+'drives.json.gz')
enc=lambda P,m=10:(lambda z:[int(v) for v in np.r_[z[:1],np.diff(z,axis=0)].ravel()])((lambda z:z[np.r_[True,np.any(np.diff(z,axis=0)!=0,axis=1)]])(np.round(np.array(P)*m).astype(int)))
def warp(P,f,step):
    q=np.array(LineString(P).segmentize(step).coords); u=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]; E=np.array([f(p,s) for p,s in zip(q,u)])
    if np.abs(E).max()<.02: return None
    U=np.arange(0,u[-1]+1,1.)
    for j in(0,1): E[:,j]=np.where(np.minimum(u,u[-1]-u)>3,np.interp(u,U,NW.gauss(np.interp(U,u,E[:,j]),12)),E[:,j])      # changes of line drawn out; a lane keeps its ends
    n=q+E; org={(round(p[0],2),round(p[1],2)) for p in P}; m=np.abs(E).max(1)>.005; k=[m[max(0,j-1):j+2].any() or (round(p[0],2),round(p[1],2)) in org for j,p in enumerate(q)]; v=np.r_[0,np.cumsum(np.hypot(*np.diff(n,axis=0).T))]; return n[k],lambda s:float(np.interp(s,u,v))
if PL: PF=NW.ROOT+'/tools/furniture_places.py'; text=open(PF).read(); assert '# refit' not in text,'already moved'; text+='# refit: the points above follow the kerbs of net_width_data.REFIT\n'; places=json.load(gzip.open(NW.ROOT+'/game/assets/furniture/places.json.gz'))
for name in todo:
    rt,rows=M.REFIT[name]; S0,S1=rows[0][0]-46.,rows[-1][1]+46.; new=next(r for r in W.wd.R if r.name==rt)
    old=NW.Ref(rt,M.rows(rt,(name,)),raw[rt]); old.clamp(W.btree,W._b); I=np.arange(new.n); g=lambda v,i:float(np.interp(i,I,v)); _c={}; cnt.clear(); near=LineString(new.P[int(S0/2):int(S1/2)+1]).buffer(20)
    def where(p):
        q=Point(p)
        if not near.contains(q) or new.L.distance(q)>17: return None
        i=g(I,np.interp(new.L.project(q),new.arc,I)) if 0 else float(np.interp(new.L.project(q),new.arc,I))
        if not S0<i*2<S1: return None
        k=min(int(i),new.n-2); f=i-k; c=new.P[k]*(1-f)+new.P[k+1]*f; n=new.N[k]*(1-f)+new.N[k+1]*f; n=n/np.hypot(*n); return i,(p[0]-c[0])*n[0]+(p[1]-c[1])*n[1],n
    def delta(i,o,lane=True):
        """from the place under the old rows back to the line of the map, and out again under the new"""
        k=(round(i*4)/4,lane)
        if k not in _c: a=np.array([x+val(old,k[0],x,lane) for x in X]); _c[k]=(np.maximum.accumulate(a),np.array([x+val(new,k[0],x,lane) for x in X]))
        a,b=_c[k]; return float(np.interp(o,X,np.interp(X,a,b)-X)) if abs(o)<25 else 0.
    def mv(x,y):
        z=where((x,y))
        if not z: return r2(x),r2(y)
        d=delta(*z[:2]); return r2(x+z[2][0]*d),r2(y+z[2][1]*d)
    side=lambda p,s=0:(lambda z:np.zeros(2) if not z else z[2]*delta(*z[:2]))(where(p))
    if PL:
        for a,k in [(a,k) for v in places.values() for L,k in((v['clear'],0),(v['items'],1)) for a in L]:
            z=mv(*a[k:k+2])
            if math.dist(z,a[k:k+2])>.05:
                print('   ',a[:4],'->',z); C('places' if k else 'clear')
                for c in(', ',','): text=text.replace('%s%s%s'%(a[k],c,a[k+1]),'%s%s%s'%(z[0],c,z[1]))
                a[k:k+2]=z
        print(name,dict(cnt)); continue
    for f,t in T.items():
        for l in t['lanes']:
            P=np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10
            if len(P)<2 or not LineString(P).intersects(near): continue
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
    for id,d in D.items():
        P=xy(d['line']); G0=LineString(P)
        if not G0.intersects(near): continue
        st=np.array([a[0]/10 for a in ix['routes'][id]['stops']])
        def path(p,s):
            z=where(p)
            if not z: return np.zeros(2)
            i,o,n=z; gl,gr,dl,dr,ol,or_=g(new.g[0],i),g(new.g[1],i),g(new.d[0],i),g(new.d[1],i),g(old.d[0],i),g(old.d[1],i)
            if not -gr-max(dr,or_)-.3<o<gl+max(dl,ol)+.3: return n*delta(i,o)
            a=G0.interpolate(max(0,s-2)); b=G0.interpolate(min(G0.length,s+2)); c=(b.x-a.x)*n[1]-(b.y-a.y)*n[0]; base=delta(i,o)
            if abs(c)<3: return n*base      # crosses the street here
            left=c>0; k=max([float(NW.smooth(min(1,max(0,(40-v)/24)))) if v>=0 else float(NW.smooth(min(1,max(0,(28+v)/22)))) for v in st-s]); q=base*(1-k)+(dl-ol if left else or_-dr)*k
            l_,r_=gl+dl-1.5,-(gr+dr-1.5); u=o+q; e_=max(0,o-gl-ol+1.5) if left else max(0,-(o+gr+or_-1.5)); return n*((min(u,l_+min(.25,e_)) if left else max(u,r_-min(.25,e_)))-o)      # tyres stay off the new kerb
        e=warp(P,path,2.5)
        if not e: continue
        n,s=e; t=lambda x:dm(s(x/10)); z=LineString(n); w=np.array([z.project(Point(p)) for p in n]); ch=w[[G0.distance(Point(p))>.004 for p in n]]; lo,hi=(ch.min()-1,ch.max()+1) if len(ch) else (0,1); mid=shapely.ops.substring(z,lo,hi).simplify(.05).coords; n=[p for p,v in zip(n,w) if v<lo-.5]+list(mid)+[p for p,v in zip(n,w) if v>hi+.5]
        d['line']=[dm(v) for p in n for v in p]; d['stops']=[t(x) for x in d['stops']]; d['limit']=[[t(x),v] for x,v in d['limit']]; C('bus lines'); print('  line of',id,'longer by %.2f m'%(s(1e9)-G0.length))
        if d.get('moves'): d['moves']=[[round(s(a),1),round(s(b),1),c] for a,b,c in d['moves']]
        for k in('stops','sig','cross'):
            for x in ix['routes'][id][k]: x[0]=t(x[0])
    for p in ix['poles']:
        for k in(3,6,8): p[k:k+2]=mv(*p[k:k+2])
    for c in ix['crossings']:
        z=where(c[:2])
        if not z: continue
        i,o,n=z; kl,kr=[[g(v.g[q],i)+g(v.d[q],i) for q in(0,1)] for v in(old,new)]
        if -kl[1]-.6<o<kl[0]+.6 and abs(math.cos(c[2])*n[0]+math.sin(c[2])*n[1])<.35 and abs(c[4]-sum(kl))<1.6: q=np.array(c[:2])+n*((kr[0]-kr[1])/2-o); c[0],c[1],c[4]=r2(q[0]),r2(q[1]),round(sum(kr),1); C('crossings')
        else: c[:2]=mv(*c[:2])
    for S in ix['signals']:
        if not where(S[1:3]) and not any(where(h[:2]) for h in [*S[8],*S[9]]): continue
        S[1:3]=mv(*S[1:3]); C('signals')
        for h in S[8]: h[:2]=mv(*h[:2])
        for q in S[9]:
            f=np.array([-math.sin(q[2]),math.cos(q[2])])*q[4]/2; a,b=[(lambda p:p+side(p))(np.array(q[:2])+f*v) for v in(.98,-.98)]; L=np.hypot(*(a-b))/.98
            if abs(L-q[4])>.05 or np.hypot(*((a+b)/2-q[:2]))>.02: q[0],q[1],q[4]=r2((a+b)[0]/2),r2((a+b)[1]/2),round(float(L),1)
    done.append(name); cells=sorted({(int(x//250),int(y//250)) for i in range(int(S0/2),int(S1/2)) for x,y in [new.P[i]+new.N[i]*o for o in(-12,0,12)]}); print(name,dict(cnt),'cells',' '.join('%d_%d'%c for c in cells))
if PL: open(PF,'w').write(text); wr(NW.ROOT+'/game/assets/furniture/places.json.gz',places); sys.exit()      # 'places': once after the net, the things photographs show at single spots (tools/furniture_places.py)
for p in ix['poles']:
    if p[0]=='-19771_-8550' and 'hampton_hill' in todo:      # Uxbridge Road HK: clear of the mirrors again
        for k in(3,6): p[k],p[k+1]=r2(p[k]-math.sin(p[5])*.35),r2(p[k+1]+math.cos(p[5])*.35)
wr(G+'drives.json.gz',D); wr(G+'net/index.json.gz',ix)
for f in dirty: wr(f,T[f])
print(len(dirty),'tiles')

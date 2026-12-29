"""Street furniture and parked-vehicle slots for the net bake. Imported by net_bake.py."""
from net_common import *
import net_drives as ND
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from shapely.strtree import STRtree
CELL=250
class Hash:
    """placed things, for spacing checks"""
    def __init__(s,c=20): s.c=c; s.d=collections.defaultdict(list)
    def add(s,x,y,v=None): s.d[int(x//s.c),int(y//s.c)].append((x,y,v))
    def near(s,x,y,r):
        n=int(r//s.c)+1; a,b=int(x//s.c),int(y//s.c)
        for i in range(a-n,a+n+1):
            for j in range(b-n,b+n+1):
                for q in s.d.get((i,j),()):
                    d=math.hypot(q[0]-x,q[1]-y)
                    if d<r: yield d,q[2]
    def any(s,x,y,r,f=None): return any(f is None or f(v) for _,v in s.near(x,y,r))
def sides(N,e):
    """both kerbs of an edge at 1 m steps: position, outward normal, is it a real kerb, footway depth"""
    s=np.arange(.5,max(1,e.L-.4),1.); X=np.interp(s,e.s,e.C[:,0]); Y=np.interp(s,e.s,e.C[:,1]); w=np.interp(s,e.s,e.w); h=np.interp(s,e.s,np.unwrap(e.h)); o={}
    for sd in(1,-1):
        nx,ny=-np.sin(h)*sd,np.cos(h)*sd; x,y=X+nx*w/2,Y+ny*w/2
        if e.r68:                                                # a kerb set back behind a bay or round a refuge
            u=np.arange(0,4.3,.15); V=np.stack([N.f(x+nx*(z+.12),y+ny*(z+.12))[0] for z in u]); j=np.where((V<0).any(0),np.argmax(V<0,0),0); x=x+nx*u[j]; y=y+ny*u[j]
        v1=N.f(x+nx*.4,y+ny*.4)[0]; v0=N.f(x-nx*.5,y-ny*.5)[0]; ok=(v1<-.12)&(v0>.12)
        D=np.array([.45,.8,1.2,1.6,2.,2.5,3.,3.6,4.4,5.5,7,8.5,10]); dep=np.zeros(len(s)); go=ok.copy()
        for d in D: go&=(N.f(x+nx*d,y+ny*d)[0]<-.2)&(N.b(x+nx*d,y+ny*d)>.22); dep[go]=d
        # house frontage: how far to the first building
        fr=np.full(len(s),99.); 
        for d in(1.5,2.5,3.5,4.5,6,8,10,12,15,18): q=N.b(x+nx*d,y+ny*d)<.8; fr=np.where((fr>98)&q,d,fr)
        o[sd]=dict(s=s,x=x,y=y,nx=nx,ny=ny,h=h,ok=ok,dep=dep,fr=fr,w=w)
    return o
def reserve(N): return STRtree(N.res) if N.res else None
def parking(N):
    """slots along residential kerbs (kept off routes, mouths, stops, crossings) and cars on front drives"""
    e0=sorted(N.E,key=lambda e:(int(e.C[0][0]//200),int(e.C[0][1]//200))); N.side={}
    S=[];
    for r in N.D.values(): S+=[shapely.union_all(ND.swept(r['line'],0)[0][i:i+31]).buffer(.5) for i in range(0,1)] if False else []
    sw=[]
    for r in N.D.values():
        q,_,_=ND.swept(r['line'],.5)
        sw+=[shapely.union_all(q[i:i+26]) for i in range(0,len(q),25)]
    N.sw=sw; N.swt=STRtree(sw); near=shapely.union_all([x.simplify(15).buffer(170,quad_segs=3) for x in N.dr.values()]); shapely.prepare(near)
    lines=STRtree([Point(l['x'],l['y']) for S in N.sig for l in S['lines']]); cr=[Point(c['x'],c['y']) for c in N.cross]; ct=STRtree(cr)
    stz=[]
    for p in N.pole.values():
        f=np.array([math.cos(p['h']),math.sin(p['h'])]); stz.append(LineString([(p['x']-f[0]*24,p['y']-f[1]*24),(p['x']+f[0]*8,p['y']+f[1]*8)]).buffer(3.2))
    rt=reserve(N); st=STRtree(stz); T=collections.defaultdict(list); used=Hash(8); N.slots=Hash(10); nk=nd=nb=0
    sv=N.W.sv; arms=[LineString(e.C).buffer(float(e.w.mean())/2+1.2) for e in N.E if not e.r68]; at=STRtree(arms)
    for sd,a,b in sv.bays:                                       # the marked bays of the high streets, mostly full
        m=int((b-a)//5.7)
        for i in range(m):
            L=[4.2,4.5,4.4,4.8,4.3,5.2][int(H('bay',a,sd,i)*6)]; u=a+(b-a)*(i+.5)/m; x,y,h=sv.at(u,sd*(sv.kerb(sd,u)-1.08)); hd=h if (sd>0)!=(H('brev',a,sd,i)<.12) else h+math.pi; g=Point(x,y).buffer(2.5)
            if any(arms[k].intersects(g) for k in at.query(g)): continue
            if H('bfree',a,sd,i)<.9 and clear(x,y,hd,L,N,st,stz,lines,ct,cr): T[int(x//CELL),int(y//CELL)].append([x,y,hd+(H('bs',a,i)-.5)*.03,1,L]); used.add(x,y); nb+=1
    for i,(x,y,h) in enumerate(sv.side):
        if H('side',x,i)<.85: L=4.3+.5*H('sl',x,i); T[int(x//CELL),int(y//CELL)].append([x,y,h+(math.pi if H('sr',x,i)<.7 else 0),1,L]); used.add(x,y); N.slots.add(x,y,LineString([(x-math.cos(h)*L/2,y-math.sin(h)*L/2),(x+math.cos(h)*L/2,y+math.sin(h)*L/2)]).buffer(.92,cap_style='flat')); nb+=1
    print('parking bays',nb)
    for e in e0:
        if not near.intersects(LineString(e.C)): e.sd=None; continue
        e.sd=sides(N,e); nm=e.name; w=float(np.median(e.w)); two=e.w.min()>=7.4
        if e.rk>2 or e.ring or e.L<18: 
            pk=[]
        elif e.route or e.w.min()<(5.3 if not e.ow else 5.2) or (e.rk==2 and w<6.3) or H('nopark',nm)<.06: pk=[]
        else: pk=[1,-1] if two else [1 if H('side',nm)<.5 else -1]
        dens=.42+.45*H('dens',nm)
        for sd in pk:
            q=e.sd[sd]; ok=q['ok'].copy(); n=len(ok); bad=np.zeros(n,bool); m=[]
            tr=(e.trim[0]+4.5,e.trim[1]+4.5); ok&=(q['s']>tr[0])&(q['s']<e.L-tr[1])
            i=0; got=0
            while i<n:
                L=[4.4,4.6,4.8,5.0,4.3,5.6][int(H('len',e.id,sd,i)*6)]; k=int(math.ceil(L+.6))
                if i+k>=n: break
                if not ok[i:i+k].all(): i+=1; continue
                if H('gap',e.id,sd,i)>dens: i+=k if H('g2',e.id,i)<.6 else 2; continue
                j=i+k//2; x,y=q['x'][j]-q['nx'][j]*1.02,q['y'][j]-q['ny'][j]*1.02; hd=q['h'][j] if sd>0 else q['h'][j]+math.pi
                if H('rev',e.id,j)<.3 and not e.ow: hd+=math.pi       # plenty of people park facing the wrong way
                if clear(x,y,hd,L,N,st,stz,lines,ct,cr): T[int(x//CELL),int(y//CELL)].append([x,y,hd+(H('sk',e.id,j)-.5)*.035,0,L]); used.add(x,y); got+=k; nk+=1
                i+=k
            if got>8: e.park[0 if sd>0 else 1]=2.0
        # cars on front drives
        if e.rk<=4 and not e.ow:
            for sd in(1,-1):
                q=e.sd[sd]; n=len(q['s']); i=int(H('d0',e.id,sd)*9)
                while i<n-3:
                    j=i+1; step=8
                    if q['ok'][max(0,i-1):i+4].all() and 7.4<=q['fr'][j]<=15 and q['dep'][max(0,i-1):i+4].min()>=7 and H('drv',e.id,sd,i)<.4:
                        o=min(q['fr'][j]-2.9,2.3+2.4+H('dp',e.id,i)*1.2); x,y=q['x'][j]+q['nx'][j]*o,q['y'][j]+q['ny'][j]*o; hd=math.atan2(q['ny'][j],q['nx'][j])
                        if o>4.4 and not used.any(x,y,4.6) and inb(N,x,y,hd,4.8) and not len(rt.query(Point(x,y).buffer(2.8),'intersects')): T[int(x//CELL),int(y//CELL)].append([x,y,hd if H('fw',e.id,i)<.6 else hd+math.pi,2,4.6]); used.add(x,y); nd+=1
                    i+=step
    N.park=[[cx,cy,[[dm(a),dm(b),round(math.remainder(h,2*math.pi),2),k,dm(L)] for a,b,h,k,L in v]] for (cx,cy),v in T.items()]; N.parked=used; print('parking kerb',nk,'drives',nd,'cells',len(T))
def inb(N,x,y,h,L):
    c,s=math.cos(h),math.sin(h); X=[x+c*a-s*b for a in(-L/2,0,L/2) for b in(-.9,.9)]; Y=[y+s*a+c*b for a in(-L/2,0,L/2) for b in(-.9,.9)]
    return (N.b(X,Y)>.3).all() and (N.f(X,Y)[0]<-1.2).all()
def clear(x,y,h,L,N,st,stz,lines,ct,cr):
    c,s=math.cos(h)*L/2,math.sin(h)*L/2; g=LineString([(x-c,y-s),(x+c,y+s)]).buffer(.92,cap_style='flat')
    if len(N.W.btree.query(g,'intersects')) or any(q.intersects(g) for _,q in N.slots.near(x,y,8)): return False
    if any(N.sw[i].intersects(g) for i in N.swt.query(g)) or g.intersects(N.W.sv.quiet): return False
    if any(stz[i].intersects(g) for i in st.query(g)): return False
    return (not len(ct.query(g.buffer(11))) and not len(lines.query(g.buffer(9))) and (N.slots.add(x,y,g) or True))
from net_bake import H,centre,RK,ang
PLACES=dict(Teddington=(-450,-440),Twickenham=(148,1855),Richmond=(1790,3410),Kingston=(2000,-2050),Surbiton=(1900,-4000),Tolworth=(3300,-5450),**{'Hampton Court':(-800,-2800),'Hampton':(-2050,-1900),'Hampton Hill':(-1900,-500),'Hanworth':(-3100,560),'Hounslow':(-1750,4480),'Whitton':(-1907,2578),'Kew':(3000,5850),'Mortlake':(4700,4350),'East Sheen':(4429,3863),'Barnes':(6320,5060),'Hammersmith':(6720,6150),'Putney':(6100,3930),'Ham':(1640,300),'Petersham':(2150,1800),'Strawberry Hill':(-420,560),'Isleworth':(560,3300),'New Malden':(3700,-3000)})
def district(x,y):
    if y<-1300 and x>1100: return ('KT6' if y<-3300 else 'KT2' if y>-1700 else 'KT1'),'Royal Borough of Kingston upon Thames'
    if x>3900: return ('SW14' if x<5400 else 'SW13'),'London Borough of Richmond upon Thames'
    if y>3400 and x<-900: return 'TW3','London Borough of Hounslow'
    b='London Borough of Richmond upon Thames'
    if x>1500: return ('TW9' if y>3400 else 'TW10' if y>-300 else 'KT2'),b
    if y>1250: return ('TW2' if x<-450 else 'TW1'),b
    if x<-1500: return 'TW12',b
    return ('TW1' if y>700 else 'TW11'),b
def furniture(N):
    """everything that stands on the footway"""
    out=[]; put_=Hash(6); rt=reserve(N); res=N.res; [shapely.prepare(p) for p in res]; cnt=collections.Counter(); W=N.W
    def put(kind,x,y,h,r=.45,kerb=.3,**k):
        """r = room it needs, kerb = least distance to the road"""
        if put_.any(x,y,1.0,lambda v:v+r>.01) and any(d<v+r for d,v in put_.near(x,y,3.5)): return False
        if any(d<v+r for d,v in put_.near(x,y,3.5)): return False
        if float(N.f(x,y)[0][0])>-kerb+.03 or N.b(x,y)[0]<.2: return False
        g=Point(x,y)
        if k.pop('res',1) and any(res[i].distance(g)<r*.6 for i in rt.query(g.buffer(r))): return False
        put_.add(x,y,r); out.append(dict(kind=kind,x=x,y=y,h=h,**k)); cnt[kind]+=1; return True
    for S in N.sig:
        for h in S['heads']: put('signal',h['x'],h['y'],h['h'],r=.3,res=0,id=S['id'],group=h['group'],ped=bool(h['ped']),far=bool(h['far']),arm=False)
    for c in N.cross:
        f=np.array([math.cos(c['h']),math.sin(c['h'])]); l=np.array([-f[1],f[0]]); p=np.array([c['x'],c['y']])
        for sd in(1,-1):
            for z in(-1,1):
                if c['kind']=='zebra':
                    if z==sd: continue
                    o=N.off(*(p+l*sd*(c['len']/2+.5)+f*z*(c['width']/2+.35)),.45)
                    if o: put('belisha',*o,math.atan2(-l[1]*sd,-l[0]*sd),r=.3,res=0,id=c['id'])
            if c['kind']=='signal':                               # a push-button post on any landing without a signal post
                q=p+l*sd*(c['len']/2+.6)
                if not any(h['ped'] and math.hypot(h['x']-q[0],h['y']-q[1])<3.4 for h in N.sig[c['signal']]['heads']):
                    o=N.off(*(q-f*sd*(c['width']/2+.2)),.5); 
                    if o: put('signalped',*o,math.atan2(-l[1]*sd,-l[0]*sd),r=.3,res=0,id=c['signal'],group='p',ph=math.atan2(-l[1]*sd,-l[0]*sd))
    # guard rail beside the crossings of big junctions
    for c in N.cross:
        if c['signal'] is None or N.sig[c['signal']]['kind']!='junction' or N.sig[c['signal']]['n']<2 or N.E[c['e']].rk<4: continue
        e=N.E[c['e']]
        for sd in(1,-1):
            for dr in(1,-1):
                if H('rail',c['id'],sd,dr)<.45: continue
                for k in range(int(3+3*H('rl',c['id'],sd))):
                    s=c['s']+dr*(3.6+2*k)
                    if not e.trim[0]*.5<s<e.L-e.trim[1]*.5: break
                    p,h,w=N.pt(e,s); n=np.array([-math.sin(h),math.cos(h)])*sd; q=p+n*(w/2+.35); t=np.array([math.cos(h),math.sin(h)])
                    if (N.f([q[0]+t[0]*.9,q[0]-t[0]*.9],[q[1]+t[1]*.9,q[1]-t[1]*.9])[0]>-.2).any() or N.b(*(q+n*1.3))[0]<.2: break
                    if any(res[i].distance(Point(q))<1.05 for i in rt.query(Point(q).buffer(1.05))) or not put('guardrail',q[0],q[1],math.atan2(-n[1],-n[0]),r=.2,kerb=.2,len=2.0): break
    # lamp columns: alternate sides, spacing by class, kept even across short links
    lamps=Hash(40); near=[e for e in N.E if e.sd]; near.sort(key=lambda e:(-e.route,-e.rk,e.name,e.C[0][0]))
    for e in near:
        main=e.route or e.rk>=3; mid=e.C[len(e.C)//2]; ce=centre(*mid); gap=26. if main else 31.; 
        style='heritage' if ce=='heritage' else 'led' if (main and H('lm',e.name)<.8 or H('lm',e.name)<.45) else 'old'; ht=6 if ce=='heritage' else 10 if main and e.w.mean()>9 else 8 if main else 5
        sd=1 if H('ls',e.name)<.5 else -1; last=0
        n=len(e.sd[1]['s']); i=3
        while i<n:
            for z in((sd,-sd)):
                q=e.sd[z]
                if not q['ok'][i]: continue
                back=.55 if q['dep'][i]<3 or main else min(q['dep'][i]-.3,1.9); x,y=q['x'][i]+q['nx'][i]*back,q['y'][i]+q['ny'][i]*back
                if lamps.any(x,y,gap*.92) or q['dep'][i]<.45: break
                if put('lamp',x,y,math.atan2(-q['ny'][i],-q['nx'][i]),r=.35,style=style,height=ht): lamps.add(x,y); sd=-z; i+=int(gap*.7); break
            i+=1
    # name plates at every corner
    seen=Hash(30)
    for n,A in N.arms.items():
        if len(A)<3: continue
        c=N.at[n]; main=max(A,key=lambda a:(N.E[a[0]].route,N.E[a[0]].rk)); mn=N.E[main[0]].name
        for j,z in A:
            e=N.E[j]
            if not e.sd or not e.name or e.name==mn or e.ring or e.L<16 or seen.any(*c,28,lambda v:v==e.name): continue
            side=[1,-1] if H('np',n)<.5 else [-1,1]; done=0
            for sd in side:
                q=e.sd[sd]; m=len(q['s']); rg=range(m) if z==0 else range(m-1,-1,-1); sd_s=[i for i in rg if q['ok'][i]][:9]
                for i in sd_s[1:]:
                    d=min(q['dep'][i],2.6); 
                    if d<.8: continue
                    x,y=q['x'][i]+q['nx'][i]*(d-.12),q['y'][i]+q['ny'][i]*(d-.12); d1,bo=district(x,y); f=e.C[0 if z==0 else -1]; hd=math.atan2(f[1]-y,f[0]-x); hk=math.atan2(-q['ny'][i],-q['nx'][i])
                    if put('nameplate',x,y,hk if H('nf',n,j)<.6 else hd,r=.45,text=e.name,post=bool(d<q['dep'][i] or d>2),code=d1,borough=bo): done+=1; seen.add(*c,e.name); break
                if done and (e.rk<2 or done>1): break
    # direction signs: which arm leads to which place by the main roads
    main=[l for i,l in W.links.items() if RK.get(W.tag(i)['highway'],0)>=2]; ix={}; I=[];J=[];C=[]
    for l in main:
        a,b=ix.setdefault(l[1],len(ix)),ix.setdefault(l[2],len(ix)); t=W.tag(l[0]); L=LineString(xy(l[4])).length*{5:.8,4:1,3:1.15,2:1.5}[RK[t['highway']]]; o=oneway(t)
        if o>=0: I.append(a);J.append(b);C.append(L)
        if o<=0: I.append(b);J.append(a);C.append(L)
    G=csr_matrix((C,(J,I)),shape=(len(ix),len(ix))); pos=np.array([W.at.get(n,(0,0)) for n in ix]); pn=list(PLACES); src=[int(np.argmin(np.hypot(*(pos-PLACES[p]).T))) for p in pn]
    dist,pred=dijkstra(G,indices=src,return_predecessors=True); inv=list(ix)
    for S in N.sig+[dict(x=N.at[n][0],y=N.at[n][1],kind='junction',id=9000+n) for n,A in N.arms.items() if len(A)>2 and any(N.E[j].ring for j,_ in A) and any(N.E[j].rk>=4 and not N.E[j].ring for j,_ in A)]:
        if S['kind']!='junction': continue
        for n,A in N.arms.items():
            if math.hypot(N.at[n][0]-S['x'],N.at[n][1]-S['y'])>45: continue
            for j,z in A:
                e=N.E[j]; inn=(e.nb if z==0 else e.nf)>0
                if not inn or e.rk<3 or e.L<60 or not e.sd or math.hypot(*(N.pt(e,min(e.L,50) if z==0 else max(0,e.L-50))[0]-(S['x'],S['y'])))<40 or n not in ix: continue
                hin=N.armh(e,z,24)+math.pi; want=[]
                for k,p in enumerate(pn):
                    if not 700<dist[k][ix[n]]<7500: continue
                    # follow the best path until it is clear of the junction
                    u=ix[n]; g=0
                    while pred[k][u]>=0 and math.hypot(*(pos[u]-N.at[n]))<48 and g<30: u=pred[k][u]; g+=1
                    t=ang(math.atan2(*(pos[u]-N.at[n])[::-1]),hin)
                    if abs(t)<2.5: want.append((dist[k][ix[n]],p,'s' if abs(t)<.55 else 'l' if t>0 else 'r'))
                want.sort(); ln=[]; c=collections.Counter()
                for d,p,a in want:
                    if c[a]<2: ln.append([p,a]); c[a]+=1
                if len({a for _,a in ln})<2: continue
                ln.sort(key=lambda v:'slr'.index(v[1])); ln=ln[:5]; sd=1 if z==1 else -1; q=e.sd[sd]; m=len(q['s'])
                for off in(48,55,42,62,36,70,30):
                    i=int(off) if z==0 else m-1-int(off)
                    if not 3<i<m-3 or not q['ok'][i] or q['dep'][i]<1.2: continue
                    x,y=q['x'][i]+q['nx'][i]*1.0,q['y'][i]+q['ny'][i]*1.0; hd=e.h[min(len(e.h)-1,int(np.searchsorted(e.s,q['s'][i])))]+(math.pi if z==1 else 0)
                    if any(o['kind']=='dirsign' and math.hypot(o['x']-x,o['y']-y)<40 for o in out[-60:]): break
                    if put('dirsign',x,y,hd,r=.9,lines=ln,ref=e.t.get('ref') or '',style='primary' if e.rk>=4 else 'local'): break
    # speed limits: a pair where the limit changes, small repeaters elsewhere
    rep=Hash(100)
    for e in near:
        for z,n in((0,e.a),(1,e.b)):
            for j,y in N.arms[n]:
                g=N.E[j]
                if g is e or g.lim==e.lim or e.L<45 or not g.route or g.ring or (not e.route and e.lim>=g.lim): continue      # along the route, or into a slower side road; most side roads have only a default limit in the map
                d=1 if z==0 else -1                                # traffic entering e at this end
                if (e.nf if d>0 else e.nb)==0: continue
                for sd in(1,-1):
                    q=e.sd[sd]; m=len(q['s']); i=(int(e.trim[z])+7) if z==0 else m-1-int(e.trim[z])-7
                    if 2<i<m-2 and q['ok'][i] and q['dep'][i]>=.8: x,y=q['x'][i]+q['nx'][i]*.6,q['y'][i]+q['ny'][i]*.6; put('speed',x,y,q['h'][i]+(math.pi if d>0 else 0),r=.35,mph=e.lim,small=False); rep.add(x,y)
                break
        if e.route and e.lim!=30:
            for i in range(20,int(e.L)-20,40):
                sd=1 if H('rp',e.id,i)<.5 else -1; q=e.sd[sd]
                if q['ok'][i] and q['dep'][i]>=.8:
                    x,y=q['x'][i]+q['nx'][i]*.55,q['y'][i]+q['ny'][i]*.55
                    if (e.nf if sd>0 else e.nb) and not rep.any(x,y,190) and put('speed',x,y,q['h'][i]+(math.pi if sd>0 else 0),r=.35,mph=e.lim,small=True): rep.add(x,y)
    # give way / no entry
    for n,A in N.arms.items():
        if len(A)<3: continue
        for j,z in A:
            e=N.E[j]
            if not e.sd or e.ring or e.route and not any(N.E[k].ring for k,_ in A): continue
            inn=(e.nb if z==0 else e.nf)>0; o_=(e.nf if z==0 else e.nb)>0; m=len(e.sd[1]['s']); i=int(e.trim[z])+1 if z==0 else m-2-int(e.trim[z])
            if not 0<=i<m: continue
            hl=e.sd[1]['h'][i]
            if not o_ and inn and not any(N.E[k].ring for k,_ in A):                                     # one-way street seen from its far end
                for sd in(1,-1):
                    q=e.sd[sd]
                    if q['ok'][i] and q['dep'][i]>=.8: put('sign',q['x'][i]+q['nx'][i]*.55,q['y'][i]+q['ny'][i]*.55,hl+(math.pi if z==0 else 0),r=.35,type='noentry')
            elif inn and (n,1) and not any((k,y) in N.sigend for k,y in A) and any(N.E[k].rk>=3 or N.E[k].ring for k,_ in A) and e.rk<4 and H('gw',n,j)<(.9 if any(N.E[k].ring for k,_ in A) else .3):
                sd=-1 if z==0 else 1; q=e.sd[sd]
                if q['ok'][i] and q['dep'][i]>=.8: put('sign',q['x'][i]+q['nx'][i]*.55,q['y'][i]+q['ny'][i]*.55,hl+(0 if z==0 else math.pi),r=.35,type='giveway')
    # shopping-street clutter and suburban bits
    B=Hash(60); PB=Hash(200); PH=Hash(300); CB=Hash(80); BE=Hash(60); CY=Hash(80); PS=Hash(30)
    for p in N.pole.values():
        f=np.array([math.cos(p['h']),math.sin(p['h'])]); l=np.array([-f[1],f[0]]); k=np.array([p['x'],p['y']])
        if H('bin',p['key'])<.75:
            o=k-f*9.4+l*.7
            if put('bin',*o,p['h']-math.pi/2,r=.35): B.add(*o)
    for e in near:
        mid=e.C[len(e.C)//2]
        for sd in(1,-1):
            q=e.sd[sd]; n=len(q['s'])
            for i in range(2,n-2,3):
                if not q['ok'][i-2:i+3].all(): continue
                x0,y0,nx,ny,dep=q['x'][i],q['y'][i],q['nx'][i],q['ny'][i],q['dep'][i]; hk=math.atan2(-ny,-nx); u=H('c',e.id,sd,i); ce=centre(x0,y0); at=lambda d:(x0+nx*d,y0+ny*d); shop=q['fr'][i]<=5
                if (ce or e.rk>=3 and shop) and dep>=1.6 and not B.any(x0,y0,55 if ce else 140) and put('bin',*at(.7),hk,r=.35): B.add(x0,y0); continue
                if e.rk>=3 and dep>=2 and u<.25 and not CB.any(x0,y0,130) and put('cabinet',*at(min(dep,3.2)-.3),hk,r=.75,size=int(H('cs',x0)*3)): CB.add(x0,y0); continue
                if e.rk<3 and dep>=2 and u<.12 and not CB.any(x0,y0,260) and put('cabinet',*at(min(dep,2.4)-.3),hk,r=.6,size=0): CB.add(x0,y0); continue
                if dep>=1.6 and u<.5 and not PB.any(x0,y0,430) and (shop or e.rk>1) and put('postbox',*at(.75),hk,r=.4): PB.add(x0,y0); continue
                if ce and dep>=2.5 and shop and u<.4 and not PH.any(x0,y0,700) and put('phone',*at(min(dep,3)-.75),hk,r=.7): PH.add(x0,y0); continue
                if (ce or e.route) and dep>=3 and u<.35 and not BE.any(x0,y0,85 if ce else 330) and put('bench',*at(min(dep,3.6)-.6),hk,r=1.0): BE.add(x0,y0); continue
                if ce and dep>=2.5 and u>.6 and not CY.any(x0,y0,110) and put('cyclestand',*at(1.0),hk,r=1.9,kerb=.5,n=3+int(u*10)%3): CY.add(x0,y0); continue
                if e.park[0 if sd>0 else 1] and u<.4 and dep>=.8 and not PS.any(x0,y0,62) and put('parksign',*at(.5),hk,r=.25,text=['Permit holders only','Mon - Fri 10 am - 4.30 pm','Pay by phone or permit holders','Mon - Sat 8.30 am - 6.30 pm'][int(H('pt',e.name)*4)]): PS.add(x0,y0); continue
                if e.rk<=4 and not ce and 4<q['fr'][i]<14 and dep>=2 and H('wh',e.id,sd,i//3)<(.10 if e.rk>2 else .16):
                    m=1+int(H('wn',x0)*3); put('wheelie',*at(min(2.6,dep)-.45),hk,r=.35+.3*m,n=m,cols=[['black','blue','green'],['black','green','blue'],['blue','black','brown']][int(H('wc',e.name)*3)][:m])
                if ce and dep>=1.8 and i<n and (q['s'][i]<e.trim[0]+7 or q['s'][i]>e.L-e.trim[1]-7) and H('bo',e.id,sd,q['s'][i]<e.L/2)<.45: put('bollard',*at(.45),hk,r=.3,style='heritage' if ce=='heritage' else 'black')
    T=collections.defaultdict(list)
    for o in out: T[int(o['x']//CELL),int(o['y']//CELL)].append(o)
    N.items=out
    def enc(o):
        o=dict(o); r=[o.pop('kind'),round(o.pop('x'),2),round(o.pop('y'),2),round(math.remainder(o.pop('h'),2*math.pi),2)]
        if 'ph' in o: o['ph']=round(math.remainder(o['ph'],2*math.pi),2)
        o={k:v for k,v in o.items() if v is not False}
        return r+([o] if o else [])
    N.furn=[[cx,cy,[enc(o) for o in v]] for (cx,cy),v in T.items()]; print('furniture',len(out),dict(cnt))

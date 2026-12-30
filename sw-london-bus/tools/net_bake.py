"""Stage 2 of the net bake: stops, signals, crossings, lane graph, then furniture and parking (net_street.py).
python3 tools/net_drives.py && python3 tools/net_bake.py      writes game/data/net/   (run order matters: uses drives.json.gz and patch.json.gz)"""
import sys,time,glob
from net_common import *
import net_drives as ND
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.ndimage import gaussian_filter1d
RK={'trunk':5,'primary':4,'secondary':3,'tertiary':2,'trunk_link':5,'primary_link':4,'secondary_link':3,'tertiary_link':2,'unclassified':1,'residential':1,'living_street':1}
TILE=1000
def H(*a):
    """stable hash to 0..1"""
    x=2166136261
    for v in a:
        for c in str(v): x=((x^ord(c))*16777619)&0xffffffff
    x^=x>>15; x=(x*2246822519)&0xffffffff; x^=x>>13; return (x&0xffffff)/16777216
ang=lambda a,b:math.remainder(a-b,2*math.pi)
# ---- where signals really are (or very plausibly are): x, y, radius that swallows the junction, name
SIGNALS=[(431,-139,34,'Ferry Road / Kingston Road'),(-662,-422,42,'Broad Street / Stanley Road'),(-245,-360,14,'High Street / Waldegrave Road'),
 (37,1710,30,'King Street / Cross Deep'),(148,1855,30,'King Street / London Road'),(262,1965,16,'York Street / Arragon Road'),(48,2106,34,'London Road / Railway Approach'),(-85,2290,46,'London Road / Whitton Road'),
 (-182,1038,28,'Cross Deep / Waldegrave Road'),(-669,1627,30,'Twickenham Green'),(812,2376,16,'Richmond Road / Crown Road'),(1282,2764,16,'Richmond Road / St Margarets Road'),
 (1720,3135,18,'Bridge Street / Hill Street'),(1673,3277,24,'Hill Street / Red Lion Street'),(1962,3349,18,'Eton Street / Paradise Road'),(2132,3444,16,'Sheen Road / Paradise Road'),(2238,3495,16,'Sheen Road / Church Road'),
 (2027,3798,16,'Kew Road / Church Road'),(3711,4350,62,'Chalkers Corner'),(-1656,-110,16,'Park Road / High Street'),(-1981,-921,16,'Uxbridge Road / High Street'),(-2049,-1940,16,'Church Street / Thames Street'),
 (642,-734,16,'Kingston Road / Kingston Lane'),(1555,-2109,16,'Kingston Bridge'),(1991,-1950,16,'Wood Street'),(1866,-1911,16,'Sopwith Way'),(1921,-1834,16,'Kingsgate Road'),(2063,-1874,16,'Richmond Road / Sopwith Way'),
 (2320,-2146,34,'Queen Elizabeth Road'),(2075,-2182,34,'Wheatfield Way'),(2041,-1749,34,'Richmond Road / Kingsgate Road'),(1999,-1443,16,'Richmond Road / Kings Road'),(1612,2,16,'Richmond Road / Tudor Drive'),(1732,605,16,'Ham Common'),
 (1792,-3138,16,'Surbiton Road / Penrhyn Road'),(1819,-2833,16,'Penrhyn Road / Grove Crescent'),(2170,-3881,40,'Ewell Road / St Mark\'s Hill'),(2430,-4985,50,'Ewell Road / Ditton Road'),(2877,-5205,16,'Ewell Road / Red Lion Road'),(3198,-5347,40,'Tolworth Broadway'),
 (-1412,668,16,'Fulwell'),(-1066,229,16,'Stanley Road / Shacklegate Lane'),(-1907,2578,16,'Whitton High Street'),(-2093,2903,16,'Kneller Road / Hounslow Road'),(-2244,3729,24,'Whitton Road / Cross Lances Road'),(-2320,3948,16,'Hanworth Road / Hanworth Terrace'),(-2229,4129,48,'Hanworth Road / Grove Road'),
 (-1826,4450,20,'High Street / School Road'),(-1708,4515,24,'High Street / Kingsley Road'),(-2261,-620,20,'Uxbridge Road / Hanworth Road'),
 (6320,5062,44,'Castelnau / Church Road'),(6414,4436,16,'Rocks Lane / Mill Hill Road'),(5996,3917,18,'Upper Richmond Road / Rocks Lane'),(5671,3894,18,'Upper Richmond Road / Priory Lane'),(4429,3863,22,'Sheen Lane'),(3736,3811,18,'Clifford Avenue'),(2899,3521,24,'Sheen Road / Manor Road'),
 (2655,-2139,40,'London Road / Cambridge Road'),(2805,-1999,16,'London Road / Coombe Road'),(3019,5869,18,'Kew Road / Mortlake Road')]
RINGSIG=[(2110,3885,90,'Richmond Circus'),(2917,4184,60,'Manor Circus')]          # signalled roundabouts: each entry against the ring
RINGOFF={'Manor Circus':[(2930,4182,0),(2919,4169,52),(2917,4200,4),(2900,4186,2)]}                                # seconds after the first, found by running traffic there
CENTRES=[(100,1850,260,'heritage'),(1800,3380,420,'heritage'),(-480,-430,230,'town'),(2000,-2150,520,'town'),(4430,3870,300,'town'),(-1850,2560,260,'town'),(6320,5060,220,'town'),(2100,-4000,380,'town'),(-1750,4480,320,'town'),(3300,-5400,250,'town'),(1010,2560,230,'town'),(-2050,-1850,200,'heritage'),(-2050,-700,320,'town')]
def centre(x,y):
    for a,b,r,k in CENTRES:
        if (x-a)**2+(y-b)**2<r*r: return k
class Edge: pass
def head1(Q,i):
    a,b=Q[max(0,i-1)],Q[min(len(Q)-1,i+1)]; return math.atan2(b[1]-a[1],b[0]-a[0])
class Net:
    def __init__(N):
        N.W=W=World(); ND.junctions(W); N.D=load('game/data/drives.json.gz')
        N.dr={k:LineString(xy(d['line'])) for k,d in N.D.items()}
        try: pat=[Polygon(xy(p)) for p in load('game/data/net/patch.json.gz')]
        except FileNotFoundError: pat=[]
        for p in pat: W.spoly.append(p.buffer(0)); W.sgrade.append(0); W.sband.append(9)
        W.stree=STRtree(W.spoly); W.buildings()
        class FS(ND.Sdf): PAD,R=4,.4
        N.F=FS(W)
        class BS(FS):
            def tile(f,k):                                        # distance to the nearest building, - inside
                x0,y0=k[0]*f.T-f.PAD,k[1]*f.T-f.PAD; n=int((f.T+2*f.PAD)/f.R); im=Image.new('1',(n,n)); d=ImageDraw.Draw(im)
                for i in W.btree.query(box(x0,y0,x0+n*f.R,y0+n*f.R)):
                    for q in getattr(W._b[i],'geoms',[W._b[i]]):
                        if q.geom_type=='Polygon' and not q.is_empty: d.polygon([((x-x0)/f.R-.5,(y-y0)/f.R-.5) for x,y in q.exterior.coords],fill=1)
                m=np.asarray(im)
                if not m.any(): return np.full((n,n),99,np.float32)
                return ((ND.distance_transform_edt(~m)-ND.distance_transform_edt(m))*f.R).astype(np.float32)
        N.B=BS(W); N.disk={}; N.cp=os.environ.get('NETCACHE2'); ph=lambda k:tuple(sorted(round(p.area*100)+int(p.bounds[0]) for p in pat if p.bounds[0]<k[0]*64+80 and p.bounds[2]>k[0]*64-16 and p.bounds[1]<k[1]*64+80 and p.bounds[3]>k[1]*64-16))
        if N.cp:                                                  # optional: keep the distance tiles between runs
            import pickle; N.disk=pickle.load(open(N.cp,'rb')) if os.path.exists(N.cp) else {}
            for nm,o in(('f',N.F),('b',N.B)):
                def tile(k,nm=nm,raw=o.tile):
                    q=(nm,int(k[0]),int(k[1]),ph(k) if nm=='f' else 0)
                    if q not in N.disk: N.disk[q]=raw(k).astype(np.float16)
                    return N.disk[q].astype(np.float32)
                o.tile=tile
        N.near=shapely.union_all([g.simplify(6) for g in N.dr.values()]); N.n250=shapely.union_all([x.simplify(15).buffer(250,quad_segs=3) for x in N.dr.values()]); shapely.prepare(N.n250)
        N.onr={abs(i) for r in W.routes.values() for _,i in r['links']}
        N.on68={abs(i) for k in('R68-in','R68-out') for _,i in W.routes[k]['links']}
        N.res=[]                                                  # reserved polygons nothing may stand in
    def f(N,x,y):
        if len(N.F.a)>6000: N.F.a.clear(); N.F.ix.clear()
        return N.F(np.atleast_1d(np.asarray(x,float)),np.atleast_1d(np.asarray(y,float)))
    def b(N,x,y):
        if len(N.B.a)>6000: N.B.a.clear(); N.B.ix.clear()
        return N.B(np.atleast_1d(np.asarray(x,float)),np.atleast_1d(np.asarray(y,float)))[0]
    def off(N,x,y,d=.6,reach=9):
        """nearest spot on the footway at least d from the kerb, or None"""
        x0,y0=x,y
        for _ in range(14):
            v,gx,gy=N.f(x,y); v=float(v[0])
            if v<-d+.06: break
            x-=float(gx[0])*(v+d+.03); y-=float(gy[0])*(v+d+.03)
        v=float(N.f(x,y)[0][0]); return (x,y) if v<-d+.12 and math.hypot(x-x0,y-y0)<reach and N.b(x,y)[0]>.2 else None
    # ---- graph
    def graph(N):
        W=N.W; el={}
        for i,l in W.links.items():
            t=W.tag(i); k=RK.get(t['highway'],0)
            if i in N.onr: k=k or 1
            if not k or (i not in N.onr and (t.get('access') in('private','no') or t.get('motor_vehicle') in('no','private'))): continue
            if N.n250.intersects(LineString(xy(l[4]))): el[i]=k
        nd=collections.defaultdict(list)
        for i in el: l=W.links[i]; nd[l[1]].append(i); nd[l[2]].append(i)
        def key(i,d): t=W.tag(i); a,_,c=split(t,d); return (oneway(t)*d,a,c,t.get('name'),t.get('maxspeed'),el[i],t.get('junction'),i in N.onr)
        N.E=[]; used=set()
        def walk(i,d):
            ch=[(i,d)]; L=LineString(xy(W.links[i][4])).length; used.add(i)
            while True:
                j,e=ch[-1]; l=W.links[j]; n=l[2] if e>0 else l[1]
                if len(nd[n])!=2: break
                o=[k for k in nd[n] if k!=j]
                if not o or o[0] in used: break
                m=W.links[o[0]]; g=1 if m[1]==n else -1
                if key(o[0],g)!=key(j,e): break
                q=LineString(xy(m[4])).length
                if L+q>420: break
                ch.append((o[0],g)); used.add(o[0]); L+=q
            return ch
        def start(i,d):                                           # does a chain have to begin here?
            l=W.links[i]; n=l[1] if d>0 else l[2]
            if len(nd[n])!=2: return True
            o=[k for k in nd[n] if k!=i]
            if not o: return True
            m=W.links[o[0]]; g=1 if m[2]==n else -1; return key(o[0],g)!=key(i,d)
        order=sorted(el)
        for ps in(0,1):
            for i in order:
                for d in((1,-1) if oneway(W.tag(i))>=0 else (-1,1)):
                    if i in used or (ps==0 and not start(i,d)): continue
                    e=Edge(); e.ch=walk(i,d); N.E.append(e)
        N.at={}; N.arms=collections.defaultdict(list)
        for n,e in enumerate(N.E):
            e.id=n; e.t=t=W.tag(e.ch[0][0]); e.d0=e.ch[0][1]; e.rk=el[e.ch[0][0]]; pts=[]; w=[]; o=[]; ol=[]
            nf,_,nb=split(t,e.d0); nf,nb=(0,0) if e.ch[0][0]==9000001 else (nf,nb); e.nf,e.nb=nf,nb; ow=oneway(t)*e.d0; e.ow=ow
            for i,d in e.ch:
                a=xy(W.links[i][4])[::d]; u=W.tag(i); g=LineString(a); m=max(1,int(round(g.length/2)))
                for j in range(m): p=g.interpolate(j/m*g.length); pts.append((p.x,p.y)); w.append(width(u))
            pts.append(tuple(a[-1])); w.append(w[-1]); e.C=np.array(pts); e.w=gaussian_filter1d(np.array(w,float),2) if len(w)>3 else np.array(w,float)
            e.s=np.r_[0,np.cumsum(np.hypot(*np.diff(e.C,axis=0).T))]; e.L=e.s[-1]; e.h=ND.head(gaussian_filter1d(e.C,1,axis=0,mode='nearest') if len(e.C)>6 else e.C)
            l=W.links[e.ch[0][0]]; e.a=l[1] if e.ch[0][1]>0 else l[2]; l=W.links[e.ch[-1][0]]; e.b=l[2] if e.ch[-1][1]>0 else l[1]
            e.route=any(i in N.onr for i,_ in e.ch); e.r68=any(i in N.on68 for i,_ in e.ch); e.name=t.get('name') or ''; e.ring=t.get('junction') in('roundabout','circular'); e.lim=int(num(t.get('maxspeed')) or 20); e.park=[0,0]
            N.at[e.a]=e.C[0]; N.at[e.b]=e.C[-1]; N.arms[e.a].append((n,0)); N.arms[e.b].append((n,1))
        # how far each end is set back so that lanes stop short of the crossing road
        for e in N.E:
            e.trim=[0,0]
            for z,n in((0,e.a),(1,e.b)):
                h0=N.armh(e,z); w0=e.w[0 if z==0 else -1]; r=0
                for j,y in N.arms[n]:
                    if (j,y)==(e.id,z): continue
                    f=N.E[j]; c=abs(ang(N.armh(f,y),h0)); wf=f.w[0 if y==0 else -1]
                    if c>2.75: continue
                    r=max(r,min(14,(wf/2+w0/2*max(0,math.cos(c)))/max(.35,math.sin(min(c,math.pi/2)))+.8))
                e.trim[z]=r if len(N.arms[n])>2 else (1.2 if len(N.arms[n])==2 else min(4,e.L/3))
            q=sum(e.trim)
            if q>e.L-2.5: e.trim=[x*max(.1,(e.L-2.5))/q if e.L>3.5 else e.L*.25 for x in e.trim]
        print('edges',len(N.E),'nodes',len(N.arms),'km',round(sum(e.L for e in N.E)/1000))
    def armh(N,e,z,far=9):
        """direction leaving the node along the edge"""
        C=e.C if z==0 else e.C[::-1]; k=min(len(C)-1,max(1,int(far/2))); return math.atan2(*(C[k]-C[0])[::-1])
    def pt(N,e,s): return np.array([np.interp(s,e.s,e.C[:,0]),np.interp(s,e.s,e.C[:,1])]),e.h[min(len(e.h)-1,int(np.searchsorted(e.s,s)))],float(np.interp(s,e.s,e.w))
    # ---- stops
    def stops(N):
        W=N.W; N.pole={}; N.rstops={}
        for id,r in W.routes.items():
            L=N.dr[id]; o=[]
            for (nm,let,X,Y,_),s in zip(r['stops'],N.D[id]['stops']):
                s/=10; k=f'{X}_{Y}'
                a,b=L.interpolate(max(0,s-4)),L.interpolate(min(L.length,s+2)); h=math.atan2(b.y-a.y,b.x-a.x)
                if k in N.pole: p=N.pole[k]; u=np.arange(max(0,s-30),min(L.length,s+30),.25); s=float(u[np.argmin(shapely.distance(shapely.line_interpolate_point(L,u),Point(p['x'],p['y'])))]); p['routes'].append(id); o.append([s,k]); continue
                q=L.interpolate(s); u=np.arange(.8,9,.05); v=N.f(q.x-math.sin(h)*u,q.y+math.cos(h)*u)[0]; j=np.argmax(v<0) if (v<0).any() else 12
                x,y=q.x-math.sin(h)*u[j],q.y+math.cos(h)*u[j]; lf=np.array([-math.sin(h),math.cos(h)]); fw=np.array([math.cos(h),math.sin(h)])
                dep=3.4
                for z in(-9,-6,-3,0):
                    c=np.array([x,y])+fw*z; dd=np.arange(.4,5,.2); B=N.b(c[0]+lf[0]*dd,c[1]+lf[1]*dd); Fv=N.f(c[0]+lf[0]*dd,c[1]+lf[1]*dd)[0]; bad=(B<.25)|(Fv>-.25); dep=min(dep,dd[np.argmax(bad)]-.1 if bad.any() else 3.4)
                dep=max(.9,dep); rk=max([W.tag(i) and RK.get(W.tag(i)['highway'],1) for _,i in r['links'][:1]]+[1]); sh=dep>=2.1 and H('sh',k)<.82; wd=min(2.6,dep-.35)
                c=np.array([x,y])+fw*-3.6+lf*(.35+wd/2)
                p=N.pole[k]=dict(key=k,name=nm,letter=let,x=x,y=y,h=h,fx=x+lf[0]*.55,fy=y+lf[1]*.55,shelter=sh,wx=c[0],wy=c[1],wl=7.6,wd=wd,cage=25,gap=u[j]-1.275,routes=[id])
                a=np.array([x,y])-fw*8.2; b=np.array([x,y])+fw*1.3; o.append([s,k]); N.res.append(Polygon([a-lf*.4,b-lf*.4,b+lf*(dep+.2),a+lf*(dep+.2)]))
            N.rstops[id]=o
        g=np.array([p['gap'] for p in N.pole.values()]); [print('   wide stop',p['name'],p['letter'],p['routes'],round(p['x']),round(p['y']),round(p['gap'],2)) for p in N.pole.values() if p['gap']>.75]; print('stops',sum(map(len,N.rstops.values())),'poles',len(N.pole),'shelters',sum(p['shelter'] for p in N.pole.values()),'kerb gap at stop, m: median %.2f, 5-95%% %.2f-%.2f, max %.2f'%(np.median(g),*np.percentile(g,[5,95]),g.max()))
    # ---- signals and crossings
    def signals(N):
        N.sig=[]; N.cross=[]; N.sigend={}; ids=list(N.arms); P=np.array([N.at[n] for n in ids])
        def add(nodes,name,ring=False):
            nodes=set(nodes); arms=[]
            for n in nodes:
                for j,z in N.arms[n]:
                    e=N.E[j]; o=e.b if z==0 else e.a
                    if o in nodes and not ring: continue
                    inn=(e.nb if z==0 else e.nf)>0; arms.append(dict(e=e,z=z,n=n,h=N.armh(e,z,24),inn=inn,rk=e.rk+(.5 if e.route else 0)))
            A=[a for a in arms if a['inn']]
            if len(A)<2: return print('  signal skipped, arms',len(A),name)
            for a in A:                                          # neighbouring carriageways of one road count together
                a['g']=None
            grp=[]
            for a in sorted(A,key=lambda a:-a['rk']):
                m=[g for g in grp if any(abs(ang(a['h'],b['h']))<.45 for b in g)]
                (m[0].append(a) if m else grp.append([a]))
            st=[]; left=grp[:]
            while left:                                           # opposite approaches run together
                a=left.pop(0); c=[(abs(ang(a[0]['h']+math.pi,b[0]['h']))+.4*abs(a[0]['rk']-b[0]['rk']),i) for i,b in enumerate(left)]
                m=min(c) if c else (9,0); st.append([a]+([left.pop(m[1])] if m[0]<.95 and not ring else []))
            c=np.mean([N.at[n] for n in nodes],axis=0); S=dict(id=len(N.sig),name=name,x=c[0],y=c[1],heads=[],lines=[],kind='junction',n=len(st),ped=not ring)
            rk=[max(a['rk'] for g in q for a in g) for q in st]; S['green']=[26 if k>=4 else 20 if k>=3 else 13 if len(st)>2 else 15 for k in rk]
            if len(st)==2 and rk[0]>rk[1]+1: S['green'][0]=32
            for gi,q in enumerate(st):
                for g in q:
                    for a in g: a['g']=gi
            big=len(nodes)>2 or max(rk)>=4.5
            for a in arms:
                e,z=a['e'],a['z']; tr=e.trim[z]; room=e.L-tr-e.trim[1-z]
                cr=not ring and (a['inn'] or e.ow) and room>12 and not e.ring and (big or H('pc',S['id'],e.id)<.75) and (e.w[0 if z==0 else -1]>5)
                back=tr
                if cr:
                    s=tr+2.4 if z==0 else e.L-tr-2.4; p,h,w=N.pt(e,s)
                    if N.crossok(p,h,w,6,bool(e.ow)) or e.r68 and w>5 and N.crossok(*N.kerbs(p,h,w)[:1],h,N.kerbs(p,h,w)[1],3,bool(e.ow)): p,w=N.kerbs(p,h,w); N.cross.append(dict(id=len(N.cross),x=p[0],y=p[1],h=h,width=3.0,len=w,kind='signal',signal=S['id'],e=e.id,s=s)); back=tr+5.4
                    else: cr=False
                if a['inn']:
                    back=min(back+(.6 if not cr else 0),tr+max(.3,room-1)); s=back if z==0 else e.L-back; p,h,w=N.pt(e,s); d=-1 if z==0 else 1; hd=h if d>0 else h+math.pi
                    n,lw,_=split(e.t,e.d0*d); os=[laneoff(e.t,e.d0*d,k) for k in range(n)]; c=float(np.mean(os)); lf=np.array([-math.sin(hd),math.cos(hd)]); fw=np.array([math.cos(hd),math.sin(hd)])
                    q=p+lf*c; S['lines'].append(dict(x=q[0],y=q[1],h=hd,group=a['g'],width=min(n*lw,w if e.ow else w/2+(.0 if n==1 else 1.7))))
                    N.sigend[(e.id,z)]=(S['id'],a['g'],back)
                    want=[(p+fw*.9+lf*(w/2+.65),False)]
                    if n>1 or e.ow: want.append((p+fw*.9-lf*(w/2+.65),False))
                    dist=back+tr+(6 if len(nodes)<3 else 12); 
                    if not ring: want.append((p+fw*(dist+4)-lf*(w/2+.8),True))
                    for q,far in want:
                        o=N.off(*q)
                        if o and not any(math.hypot(o[0]-u['x'],o[1]-u['y'])<1.3 and abs(ang(u['h'],hd+math.pi))<1 for u in S['heads']): S['heads'].append(dict(x=o[0],y=o[1],h=hd+math.pi,group=a['g'],ped=cr and not far,far=far))
            N.sig.append(S)
        for x,y,r,nm in [q for q in SIGNALS if not any(math.hypot(q[0]-a,q[1]-b)<12 for a,b in N.W.sv.NOSIG)]+N.W.sv.SIG:
            k=[ids[i] for i in np.where(np.hypot(P[:,0]-x,P[:,1]-y)<r)[0]]; k=[n for n in k if len(N.arms[n])>2]
            if not k: print('  no junction at',nm); continue
            add(k,nm)
        for x,y,r,nm in RINGSIG:
            for i in np.where(np.hypot(P[:,0]-x,P[:,1]-y)<r)[0]:
                A=[(N.E[j],z) for j,z in N.arms[ids[i]]]
                if len(A)>2 and any(e.ring for e,_ in A) and any(not e.ring and e.rk>=3 and (e.nb if z==0 else e.nf)>0 for e,z in A): add([ids[i]],nm,True)
        nj=len(N.sig)
        # stand-alone crossings: the source splits a road where a footpath crosses it
        W=N.W; cand=[]; jn=STRtree([Point(N.at[n]) for n in N.arms if len(N.arms[n])>2]); pol=STRtree([Point(p['x'],p['y']) for p in N.pole.values()]); 
        for e in N.E:
            if not e.route or e.ring or e.r68: continue          # along the R68 only what is really there
            s=0
            for (i,d),(j,_) in zip(e.ch,e.ch[1:]):
                s+=LineString(xy(W.links[i][4])).length; l=W.links[i]; n=l[2] if d>0 else l[1]
                if len(W.deg[n])!=2: continue
                p,h,w=N.pt(e,s); q=Point(p)
                if jn.query_nearest(q,return_distance=True)[1][0]<17 or not N.crossok(p,h,w,9): continue
                dp=pol.query_nearest(q,return_distance=True)[1][0]
                if dp<11: continue
                cand.append((dp if dp>16 else dp+20,e,s,p,h,w))
        # and mid-link fallbacks near stops where nothing is marked
        for p in N.pole.values():
            for e in N.E:
                if not e.route or e.ring or e.r68 or abs(e.C[len(e.C)//2][0]-p['x'])>260 or abs(e.C[len(e.C)//2][1]-p['y'])>260: continue
                q=np.array([p['x'],p['y']])-24*np.array([math.cos(p['h']),math.sin(p['h'])]); d=np.hypot(*(e.C-q).T); k=int(np.argmin(d))
                if d[k]>8 or not 12<e.s[k]<e.L-12: continue
                c,h,w=N.pt(e,e.s[k]); 
                if jn.query_nearest(Point(c),return_distance=True)[1][0]>20 and pol.query_nearest(Point(c),return_distance=True)[1][0]>14 and N.crossok(c,h,w,9): cand.append((60+H(p['key'])*200,e,e.s[k],c,h,w))
        cand.sort(key=lambda c:c[0]); real=[]; ET=STRtree([LineString(e.C) for e in N.E])
        for x,y,k in N.W.sv.crossings():
            q=Point(x,y); b=None
            for i in ET.query(q.buffer(3.2)):
                e=N.E[i]; g=LineString(e.C); s=g.project(q); d=g.distance(q)+(0 if e.rk>=2 else 2)-(1.5 if e.route else 0)
                if e.L>5 and 1.8<s<e.L-1.8 and g.distance(q)<3.2 and (b is None or d<b[0]): b=(d,e,s)
            if not b or k=='signal' and any(math.hypot(S['x']-x,S['y']-y)<48 for S in N.sig[:nj]): continue
            _,e,s=b; p,h,w=N.pt(e,s)
            if any(math.hypot(c[3][0]-p[0],c[3][1]-p[1])<(5 if e.ow and c[1].ow else 15) for c in real) or any(math.hypot(c['x']-p[0],c['y']-p[1])<12 for c in N.cross): continue
            real.append((k,e,s,p,h,w))
        for sc,e,s,p,h,w in real+cand:
            ce=centre(*p); gap=130 if ce else 300
            if not isinstance(sc,str) and any(math.hypot(c['x']-p[0],c['y']-p[1])<gap for c in N.cross) or any(math.hypot(c['x']-p[0],c['y']-p[1])<70 for c in N.sig): continue
            p,w=N.kerbs(p,h,w)
            sg=sc=='signal' if isinstance(sc,str) else e.rk>=5 or e.lim>=30 and H('k',round(p[0]))<.8 or H('k',round(p[0]))<.42 or w>9; c=dict(id=len(N.cross),x=p[0],y=p[1],h=h,width=3.0 if sg else 3.4,len=w,kind='signal' if sg else 'zebra',signal=None,e=e.id,s=s)
            if sg:
                S=dict(id=len(N.sig),name=(e.name or 'Road')+' crossing',x=p[0],y=p[1],heads=[],lines=[],kind='crossing',n=1,ped=True,green=[30]); c['signal']=S['id']
                for d in(1,-1):
                    if not (e.nf if d>0 else e.nb): continue
                    hd=h if d>0 else h+math.pi; lf=np.array([-math.sin(hd),math.cos(hd)]); fw=np.array([math.cos(hd),math.sin(hd)]); n,lw,_=split(e.t,e.d0*d); o=float(np.mean([laneoff(e.t,e.d0*d,k) for k in range(n)])); q=p-fw*3.2+lf*o
                    S['lines'].append(dict(x=q[0],y=q[1],h=hd,group=0,width=w if e.ow else w/2))
                    for q,far in((p-fw*1.8+lf*(w/2+.6),False),(p+fw*1.8-lf*(w/2+.6),True)):
                        z=N.off(*q)
                        if z: S['heads'].append(dict(x=z[0],y=z[1],h=hd+math.pi,group=0,ped=not far,far=far))
                N.sig.append(S)
            N.cross.append(c)
        for c in N.cross:                                         # keep the landings and the zig-zags clear
            f=np.array([math.cos(c['h']),math.sin(c['h'])]); l=np.array([-f[1],f[0]]); p=np.array([c['x'],c['y']]); a=c['width']/2+.1; b=c['len']/2+2.6
            c['box']=Polygon([p-f*a-l*b,p+f*a-l*b,p+f*a+l*b,p-f*a+l*b]); N.res.append(c['box'])
        for S in N.sig: S['off']=round(H('off',S['name'])*80) if S['kind']!='junction' else None
        # green wave: offsets follow the distance along the first route that passes
        for S in N.sig:
            if S['off'] is None:
                b=[(g.distance(Point(S['x'],S['y'])),g.project(Point(S['x'],S['y']))) for g in N.dr.values()]; b=[x for x in b if x[0]<40]; S['off']=round((b[0][1]/9)%88) if b else 0
        N.ringwave()
        print('signals',nj,'junction +',len(N.sig)-nj,'crossing; zebras',sum(c['kind']=='zebra' for c in N.cross),'crossings',len(N.cross),'heads',sum(len(S['heads']) for S in N.sig))
        # along the routes
        N.rsig={};N.rcross={}
        for id,L in N.dr.items():
            Q,_=ND.resample(np.array(L.coords),2.); h=ND.head(Q,2); T=STRtree([Point(p) for p in Q]); a=[];b=[]
            def hits(x,y,hh,r,mod):
                k=[i for i in T.query(Point(x,y).buffer(r)) if (abs(ang(h[i],hh))<.6 or mod and abs(ang(h[i],hh+math.pi))<.6)]; k.sort(); o=[]
                for i in k:
                    if not o or i-o[-1][-1]>15: o.append([i])
                    else: o[-1].append(i)
                return [min(g,key=lambda i:math.hypot(*(Q[i]-(x,y)))) for g in o]
            sc=L.length/(len(Q)-1)
            for S in N.sig:
                for n in S['lines']:
                    for i in hits(n['x'],n['y'],n['h'],max(2.6,n['width']/2+.8),False): u=(n['x']-Q[i][0])*math.cos(h[i])+(n['y']-Q[i][1])*math.sin(h[i]); a.append([i*sc+u,S['id'],n['group']])
            for c in N.cross:
                for i in hits(c['x'],c['y'],c['h'],c['len']/2+.5,True): u=(c['x']-Q[i][0])*math.cos(h[i])+(c['y']-Q[i][1])*math.sin(h[i]); b.append([i*sc+u,c['id']])
            a.sort(); N.rsig[id]=[x for i,x in enumerate(a) if i==0 or x[0]-a[i-1][0]>4]; b.sort(); N.rcross[id]=b
            print(f'   {id}: signals {len(N.rsig[id])} crossings {len(b)}')
    def ringwave(N):
        """signalled roundabouts: the sets are timed one after another, so that what an arm lets in meets a green ring and the ring never fills"""
        RA,AM,AR=2,3,2
        for x,y,r,nm in RINGSIG:
            Q=[S for S in N.sig if S['name']==nm and S['kind']=='junction']; Q.sort(key=lambda S:-math.atan2(S['y']-y,S['x']-x)); n=len(Q)      # clockwise, as traffic runs
            if n<3: continue
            rg=[next((g for (e,z),(i,g,_) in N.sigend.items() if i==S['id'] and N.E[e].ring),0) for S in Q]; T=[]
            for S in Q:
                G=list(S['green']); st=[0]; 
                for g in G: st.append(st[-1]+RA+g+AM+AR)
                k=max(0,88-st[-1]); G[0]+=k; T.append((G,[0,st[1]+k],max(88,st[-1])))
            C=max(t[2] for t in T); c=np.array([[S['x'],S['y']] for S in Q]); tau=[float(np.hypot(*(c[(i+1)%n]-c[i])))*1.15/7+2 for i in range(n)]; t=np.arange(C)
            on=[[(((t-T[i][1][g]-RA)%C)<T[i][0][g]).astype(float) for g in(0,1)] for i in range(n)]
            def cost(o,show=False):
                v=[0,0,0]
                for i in range(n):
                    j=(i+1)%n; k=(i+2)%n; red=1-on[j][rg[j]]; red2=1-on[k][rg[k]]; q=on[i][1-rg[i]]; m=on[i][rg[i]]; a=(t+o[i]+tau[i]-o[j]).round().astype(int)%C; b=(t+o[i]+tau[i]+tau[j]-o[k]).round().astype(int)%C
                    v[0]+=(q*red[a]).sum(); v[1]+=(m*red[a]).sum(); v[2]+=(q*(1-red[a])*red2[b]).sum()
                f=sum(on[i][1-rg[i]][(t-o[i]).astype(int)%C] for i in range(n)); return (v[0]+.4*v[1]+.5*v[2]) if not show else 'seconds of arm green that meet a red ring %d, ring green that does %d, most arms green at once %d for %d s'%(v[0],v[1],f.max(),(f==f.max()).sum())
            print('  ',nm,'before:',cost([S['off'] for S in Q],True)); o=[S['off'] for S in Q]; fix=[next((d for a,b,d in RINGOFF.get(nm,[]) if math.hypot(S['x']-a,S['y']-b)<6),None) for S in Q]
            if None not in fix: b=o[fix.index(0)]; o=[(b+d)%C for d in fix]
            else:
                best=(1e9,o)
                for tr in range(24):
                    z=[o[0]]+[int(H('ring',nm,tr,i)*C) for i in range(1,n)]; f=cost(z); go=True
                    while go:
                        go=False
                        for i in range(1,n):
                            for d in range(C):
                                y2=z[:i]+[d]+z[i+1:]; g=cost(y2)
                                if g<f-1e-6: f,z,go=g,y2,True
                    if f<best[0]: best=(f,z)
                o=best[1]
            for S,v in zip(Q,o): S['off']=int(v)
            print('  ',nm,'after: ',cost(o,True),[(round(S['x']),round(S['y']),S['off']) for S in Q])
    def kerbs(N,p,h,w):
        """middle and width of the road between its real kerbs, bays and all"""
        l=np.array([-math.sin(h),math.cos(h)]); u=w/2-.4+np.arange(0,4.4,.1); o=[]
        for sd in(1,-1): v=N.f(p[0]+l[0]*sd*u,p[1]+l[1]*sd*u)[0]; j=int(np.argmax(v<0)) if (v<0).any() else 4; o.append(float(u[j]))
        return p+l*(o[0]-o[1])/2,o[0]+o[1]
    def crossok(N,p,h,w,clear,half=False):
        """straight kerbs both sides and footway to land on"""
        l=np.array([-math.sin(h),math.cos(h)]); f=np.array([math.cos(h),math.sin(h)]); o=np.arange(-clear/2,clear/2+.1,1.); X=[];Y=[]
        for sd in(1,-1):
            q=p+l*sd*(w/2+1)+f*o[:,None]*.6; X+=q[:,0].tolist(); Y+=q[:,1].tolist()
        v=N.f(X,Y)[0]; b=N.b(X,Y); k=len(o); g=[(v[i:i+k]<-.4).all() for i in(0,k)]
        return (all(g) or half and any(g)) and (b>.1).mean()>.7   # half: one carriageway of a divided road
    def aside(N,car=.925,want=.6,top=2.2,ease=16.):
        """lanes beside the path of a bus are moved over towards their own kerb until a car in them clears it, the lanes before and after along with them; run the bus drives first"""
        from net_beside import beside,kind,spare; from net_drives import swept
        def fine(P): g=LineString(P); return shapely.get_coordinates(shapely.line_interpolate_point(g,np.linspace(0,g.length,max(2,int(math.ceil(g.length))+1))))
        P0=[fine(l['P']) for l in N.lane]; G=[P.copy() for P in P0]; HH=[np.unwrap(np.arctan2(*np.gradient(P,axis=0).T[::-1])) for P in P0]; LF=[np.c_[-np.sin(h),np.cos(h)] for h in HH]; amt=[np.zeros(len(P)) for P in P0]
        D=load('game/data/drives.json.gz'); R=[]
        for r in D.values(): S,Q,H=swept(r['line']); R.append((S,Q,H))
        T=STRtree([LineString(P) for P in P0]); near=collections.defaultdict(list)
        for ri,(S,Q,H) in enumerate(R):
            for a in range(0,len(S),50):
                u=shapely.union_all(S[a:a+60])
                for j in T.query(u.buffer(car+want+.1)): (None if N.E[N.lane[j]['e']].ring else near[int(j),ri].append(a))
        jobs=[]
        for (j,ri),A in near.items():
            S,Q,H=R[ri]; c=sorted(A); run=[[c[0],c[0]]]
            for a in c[1:]: (run[-1].__setitem__(1,a) if a-run[-1][1]<=100 else run.append([a,a]))
            for a0,a1 in run: a0=max(0,a0-10); a1=min(len(Q),a1+80); jobs.append((j,Q[a0:a1],H[a0:a1],shapely.union_all(S[a0:a1])))
        for it in range(3):          # lanes round a roundabout stay where they are
            need=[]
            for j,Q,H,u in jobs:
                i,lat,par,same,nr=beside(Q,H,G[j]); m=par&nr
                if m.sum()<2 or kind(lat,same,m)!='beside': continue
                c=spare(G[j],u); sd=np.sign(np.median(lat[m])); z=m&(c<want)&(lat*sd>-.3)
                for x in np.where(z)[0]: sg=np.sign(sd*math.cos(HH[j][x]-head1(Q,i[x]))); need.append((*G[j][x],HH[j][x],sg*(want-c[x])))
            if not need: break
            M=np.array(need); K=shapely.STRtree(shapely.points(M[:,:2])); add=[None]*len(G)
            for j,P in enumerate(G):
                q=K.query(LineString(P).buffer(ease))
                if not len(q): continue
                d=M[q][None,:,:2]-P[:,None]; f=np.c_[np.cos(HH[j]),np.sin(HH[j])]; al=np.abs((d*f[:,None]).sum(2)); la=np.abs((d*LF[j][:,None]).sum(2)); ok=(la<1.1)&(np.cos(M[q][None,:,2]-HH[j][:,None])>.9)&(al<ease)
                v=M[q][None,:,3]*ok*(.5+.5*np.cos(np.pi*np.minimum(al/ease,1))); add[j]=np.clip(v.max(1),0,None)+np.clip(v.min(1),None,0)
            for j,v in enumerate(add):
                if v is None or not np.abs(v).max()>.03 or N.E[N.lane[j]['e']].ring: continue
                amt[j]=np.clip(amt[j]+v,-top,top); s=np.sign(amt[j]); hi=np.zeros(len(s)); base=N.f(*P0[j].T)[0]; live=np.ones(len(s),bool)
                for t in np.arange(.1,top+.01,.1):          # as far as leaves a hand's breadth between the car and the kerb, or no worse than before
                    q=P0[j]+LF[j]*(s*t)[:,None]; w=N.f(*q.T)[0]; live&=(w>car+.15)|(w>=base-.001); hi=np.where(live,t,hi)
                from scipy.ndimage import minimum_filter1d
                a=np.minimum(np.abs(amt[j]),gaussian_filter1d(minimum_filter1d(hi,9,mode='nearest'),2,mode='nearest')); i=np.arange(len(a)); R1=np.abs(i[:,None]-i[None])/11.     # never faster than 1 in 11, and through nothing where the side changes
                up=np.where(s>0,a,0.); dn=np.where(s<0,a,0.); up=np.minimum(up,np.where(s<0,0.,9.)); lim=lambda v,o:(np.where(o>.05,0.,v)[None]+R1).min(1)
                amt[j]=gaussian_filter1d(lim(up,dn)-lim(dn,up),2,mode='nearest'); G[j]=P0[j]+LF[j]*amt[j][:,None]
        # two lanes must not be pushed together on the way: where they come nearer than two car widths, and nearer than they were, both go back by halves
        core=lambda P:LineString(P[3:-3]) if len(P)>9 else None
        for it in range(5):
            C1=[core(P) for P in G]; T1=STRtree([c if c is not None else Point(1e7,1e7) for c in C1]); bad=set()
            for j,c in enumerate(C1):
                if c is None or np.abs(amt[j]).max()<.1: continue
                for b in T1.query(c.buffer(2.1)):
                    if b!=j and C1[b] is not None and (q:=c.distance(C1[b]))<2.1 and q<core(P0[j]).distance(core(P0[b]))-.1: bad|={j,int(b)}
            for j in bad: amt[j]=amt[j]*(.5 if it<4 else 0); G[j]=P0[j]+LF[j]*amt[j][:,None]
            if not bad: break
        n=0; e=0.
        for l,P,a in zip(N.lane,G,amt):
            if np.abs(a).max()>.03: l['P']=np.array(LineString(P).simplify(.03).coords); l['L']=LineString(l['P']).length; n+=1; e=max(e,np.abs(a).max())
        print('lanes moved aside for a bus',n,'by up to %.2f m'%e)
    # ---- lanes
    def lanes(N):
        N.lane=[]; by={}
        for e in N.E:
            for d in(1,-1):
                n=e.nf if d>0 else e.nb
                for k in range(n):
                    o=np.array([0.]*len(e.s)); 
                    os=[]; 
                    for (i,dd) in e.ch: os+= [laneoff(N.W.tag(i),dd*d,min(k,split(N.W.tag(i),dd*d)[0]-1))]*max(1,int(round(LineString(xy(N.W.links[i][4])).length/2)))
                    os.append(os[-1]); o=gaussian_filter1d(np.array(os[:len(e.s)],float),3,mode='nearest')
                    pl,pr=(e.park if d>0 else e.park[::-1])        # parked cars push the running lanes over
                    if (pl or pr) and not e.ow: rem=e.w-pl-pr; o=(pr-pl)/2+np.minimum(rem,7.2)/4
                    if e.r68 and not e.ring: hh=np.r_[e.h,np.full(max(0,len(e.s)-len(e.h)),e.h[-1])][:len(e.s)]; o=N.W.sv.steer(e.C,hh+(0 if d>0 else math.pi),o)
                    s0,s1=e.trim[0],e.L-e.trim[1]; sm=np.r_[s0,e.s[(e.s>s0+.8)&(e.s<s1-.8)],s1]; X=np.interp(sm,e.s,e.C[:,0]); Y=np.interp(sm,e.s,e.C[:,1]); hh=np.interp(sm,e.s,np.unwrap(e.h)); oo=np.interp(sm,e.s,o)*d
                    P=np.c_[X-np.sin(hh)*oo,Y+np.cos(hh)*oo][::d]; P=np.array(LineString(P).simplify(.07).coords)
                    l=dict(id=len(N.lane),e=e.id,d=d,k=k,n=n,P=P,L=LineString(P).length,next=[],sig=0,cross=[],stops=[],lw=min(split(e.t,e.d0*d)[1],3.6)); by[e.id,d,k]=l; N.lane.append(l)
                    z=(1 if d>0 else 0); q=N.sigend.get((e.id,z))
                    if q: l['sig']=[q[0],q[1],max(.5,l['L']-(q[2]-e.trim[z]))]
        N.aside()
        for S in N.sig:                                           # stand-alone crossing signals sit mid-lane
            if S['kind']=='crossing':
                c=next(c for c in N.cross if c['signal']==S['id']); e=N.E[c['e']]
                for d in(1,-1):
                    for k in range(e.nf if d>0 else e.nb): l=by[e.id,d,k]; g=LineString(l['P']); s=g.project(Point(c['x'],c['y']))-3.2; (l.__setitem__('sig2',[S['id'],0,s]) if l['sig'] else l.__setitem__('sig',[S['id'],0,s]))
        for c in N.cross:
            e=N.E[c['e']]
            for d in(1,-1):
                for k in range(e.nf if d>0 else e.nb): l=by[e.id,d,k]; g=LineString(l['P']); s=g.project(Point(c['x'],c['y'])); (l['cross'].append([c['id'],s]) if 0<s<l['L']-.1 else None)
        T=STRtree([LineString(l['P']) for l in N.lane])
        for p in N.pole.values():
            b=None
            for i in T.query(Point(p['x'],p['y']).buffer(5)):
                l=N.lane[i]; g=LineString(l['P']); s=g.project(Point(p['x'],p['y'])); a,c=g.interpolate(max(0,s-2)),g.interpolate(min(g.length,s+2)); dd=g.distance(Point(p['x'],p['y']))
                if abs(ang(math.atan2(c.y-a.y,c.x-a.x),p['h']))<.5 and l['k']==0 and (b is None or dd<b[0]): b=(dd,i,s)
            if b: N.lane[b[1]]['stops'].append([p['key'],b[2]])
        # movements
        nt=0
        for n,A in N.arms.items():
            sg=any((j,z) in N.sigend for j,z in A); rg=any(N.E[j].ring for j,_ in A)
            rk=sorted({N.E[j].rk for j,_ in A},reverse=True); maj=[a for a in A if N.E[a[0]].rk==rk[0]]
            if len(maj)>2 or (len(maj)==1 and len(A)>2):          # the straightest pair through the junction is the major road
                pool=maj if len(maj)>2 else A; best=None
                for x in range(len(pool)):
                    for y in range(x):
                        a,b=pool[x],pool[y]; ea,eb=N.E[a[0]],N.E[b[0]]; v=abs(ang(N.armh(ea,a[1])+math.pi,N.armh(eb,b[1])))-(.35 if ea.name and ea.name==eb.name else 0)-.15*(ea.rk+eb.rk)-(.5 if ea.route and eb.route else 0)
                        if best is None or v<best[0]: best=(v,[a,b])
                maj=best[1]
            for j,z in A:
                e=N.E[j]; di=1 if z==1 else -1; ni=e.nf if di>0 else e.nb
                if not ni: continue
                out=[]
                for jj,zz in A:
                    f=N.E[jj]; do=1 if zz==0 else -1; no=f.nf if do>0 else f.nb
                    if not no: continue
                    if (jj,zz)==(j,z) :
                        if len(A)==1: out.append((math.pi,jj,do,no))
                        continue
                    t=ang(N.armh(f,zz),N.armh(e,z)+math.pi)
                    if abs(t)>2.65 and len(A)>2: continue
                    if e.ring and not f.ring and abs(t)>2.2: continue
                    out.append((t,jj,do,no))
                if not out: continue
                st=min(out,key=lambda o:abs(o[0]))
                for t,jj,do,no in out:
                    f=N.E[jj]; tn='u' if abs(t)>2.9 else 's' if (abs(t)<.42 or (t,jj)==st[:2] and abs(t)<.7) else 'l' if t>0 else 'r'
                    ks=range(ni) if tn=='s' or ni==1 else [0] if tn=='l' else [ni-1]
                    if tn=='s' and ni>1 and no<ni: ks=range(ni)
                    for k in ks:
                        ko=min(k,no-1) if tn=='s' else 0 if tn=='l' else no-1
                        if len(A)<=2: y='none';pr=3
                        elif rg: y,pr=('none',3) if e.ring else ('ring',1)
                        elif (j,z) in maj: y,pr=('none',3) if tn!='r' or not any(a!=(j,z) and a in maj for a in A) else ('oncoming',2)
                        else: y,pr='give',(1 if tn!='r' else 0)
                        s=(j,z) in N.sigend
                        if s: y,pr=('signal',3) if tn!='r' else ('oncoming',2)
                        elif sg: y,pr='none',3                     # inside a signalled junction
                        by[j,di,k]['next'].append([by[jj,do,ko]['id'],'slru'.index(tn),['none','give','oncoming','signal','ring'].index(y),pr]); nt+=1
        for l in N.lane:
            e=N.E[l['e']]; l['left']=by[e.id,l['d'],l['k']-1]['id'] if l['k']>0 else -1; l['right']=by[e.id,l['d'],l['k']+1]['id'] if l['k']+1<l['n'] else -1
        dead=sum(1 for l in N.lane if not l['next']); print('lanes',len(N.lane),'movements',nt,'lanes that end',dead)
    def write(N):
        W=N.W; tiles=collections.defaultdict(lambda:dict(names=[],lanes=[],furn=[],park=[])); nm=collections.defaultdict(dict); R=lambda v:round(float(v)*100)/100
        N.tl={}
        for l in N.lane:
            m=l['P'][len(l['P'])//2]; k=f"{math.floor(m[0]/TILE)}_{math.floor(m[1]/TILE)}"; T=tiles[k]; e=N.E[l['e']]; ni=nm[k].setdefault(e.name,len(nm[k])); q=[dm(v) for p in l['P'] for v in p]; q=q[:2]+[q[i]-q[i-2] for i in range(2,len(q))]
            T['lanes'].append([l['id'],ni,e.rk,e.lim,dm(l['lw']),(1 if e.ow else 0)|(2 if e.route else 0)|(4 if e.ring else 0),l['left'],l['right'],q,l['next'],[[a,b,dm(c)] for a,b,c in [l['sig'],l.get('sig2')] if a is not None] if l['sig'] and l.get('sig2') else [[l['sig'][0],l['sig'][1],dm(l['sig'][2])]] if l['sig'] else 0,[[a,dm(b)] for a,b in l['cross']] or 0,[[a,dm(b)] for a,b in l['stops']] or 0])
        for k,T in tiles.items(): T['names']=list(nm[k])
        for cx,cy,items in N.furn: tiles[f'{cx//4}_{cy//4}']['furn'].append([cx,cy,items])
        for cx,cy,items in N.park: tiles[f'{cx//4}_{cy//4}']['park'].append([cx,cy,items])
        for f in glob.glob(os.path.join(ROOT,'game/data/net/t_*.json.gz')): os.remove(f)
        sz=[save(f'game/data/net/t_{k}.json.gz',T) for k,T in sorted(tiles.items())]
        ix=dict(tile=TILE,tiles=sorted(tiles),
          poles=[[p['key'],p['name'],p['letter']]+[dm(p[a]*10)/10 if False else R(p[a]) for a in('x','y','h','fx','fy','wx','wy','wl','wd')]+[int(p['shelter']),p['cage']] for p in N.pole.values()],
          routes={id:dict(stops=[[dm(s),k] for s,k in N.rstops[id]],sig=[[dm(a),b,c] for a,b,c in N.rsig[id]],cross=[[dm(a),b] for a,b in N.rcross[id]]) for id in N.dr},
          signals=[[S['name'],R(S['x']),R(S['y']),S['kind'],S['n'],int(S['ped']),S['green'],S['off'],[[R(h['x']),R(h['y']),R(math.remainder(h['h'],2*math.pi)),h['group'],int(h['ped'])|int(h['far'])*2] for h in S['heads']],[[R(h['x']),R(h['y']),R(math.remainder(h['h'],2*math.pi)),h['group'],R(h['width'])] for h in S['lines']]] for S in N.sig],
          crossings=[[R(c['x']),R(c['y']),R(math.remainder(c['h'],2*math.pi)),c['width'],R(c['len']),int(c['kind']=='signal'),-1 if c['signal'] is None else c['signal']] for c in N.cross])
        a=save('game/data/net/index.json.gz',ix); print('index %.0f kB, %d tiles %.0f kB total, largest %.0f kB'%(a/1e3,len(sz),sum(sz)/1e3,max(sz)/1e3))
def main():
    import pickle,net_street; t=time.time(); N=Net(); N.graph(); print(f'{time.time()-t:.0f}s'); N.stops(); N.signals(); print(f'{time.time()-t:.0f}s'); net_street.parking(N); N.lanes(); print(f'{time.time()-t:.0f}s'); net_street.furniture(N); N.write(); print(f'{time.time()-t:.0f}s')
    if N.cp: pickle.dump(N.disk,open(N.cp,'wb'))
    return N
if __name__=='__main__': main()

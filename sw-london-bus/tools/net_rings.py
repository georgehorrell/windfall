"""python3 tools/net_rings.py     after net_nudge.py: the mini-roundabouts of tools/net_minis.py in the finished net (net_bake.py need not run again).
Bus lines of drives.json.gz pass left of the dome; traffic lanes end at the give-way lines, every movement gets its own path clockwise round the dome (fifth value of a turn, centimetres) and yields as on a ring;
posts and parked cars leave the carriageway that was added; index: signals, crossings, places along the routes, minis. `python3 tools/net_rings.py REFERENCE_DIR` starts from the drives of another tree, so that it can be run again and again."""
import glob,sys
from scipy.spatial import cKDTree
from net_common import *
import net_drives as ND
from net_minis import MINIS
D2='game/data/drives.json.gz'
F=None
SITES=[*MINIS,dict(c=(432.,-127.))]                              # places with new kerbs, Manor Road crossroads included
FOLLOW=[(5726,2218,'R68-in')]                                   # Richmond Road at (1284,2767)
def rays(p,u,far=14.):
    """metres from p along u to the kerb"""
    t=np.arange(.3,far,.1); v,_,_=F(p[0]+u[0]*t,p[1]+u[1]*t); k=np.where(v<0)[0]; return float(t[k[0]]) if len(k) else far
def round_(P,c,rho):
    """points inside the circle go clockwise along it from where the path comes in to where it goes out"""
    a=P-c; d=np.hypot(*a.T); k=np.where(d<rho)[0]
    n0=int(d.argmin()); t=P[min(len(P)-1,n0+1)]-P[max(0,n0-1)]; wrong=t[0]*(-a[n0][1])-t[1]*(-a[n0][0])>0 and d[n0]<7      # the centre lies to the left
    if wrong: k=np.where(d<max(rho,d[n0]+3.))[0]
    if not len(k): return P
    i,j=k[0],k[-1]; h0=math.atan2(*(P[max(0,i-1)]-c)[::-1]); h1=math.atan2(*(P[min(len(P)-1,j+1)]-c)[::-1]); sw=(h0-h1)%(2*math.pi)
    if sw>5.6: sw-=2*math.pi                                  # only grazes it
    n=max(2,int(abs(sw)*rho)); q=h0-np.linspace(0,1,n+1)*sw
    if wrong: z=np.linspace(0,1,n+1); e=np.clip(1-4*z*(1-z),0,1)**2; rho=(rho+(d[i]*(1-z)+d[j]*z-rho)*e)
    return ND.resample(np.r_[P[:i],np.c_[c[0]+rho*np.cos(q),c[1]+rho*np.sin(q)],P[j+1:]])[0]
def keepleft(P,half):
    """a path that runs beside a refuge goes past it on the left, far enough for a vehicle this wide"""
    for q in ISLE:
        c,s=math.cos(q['h']),math.sin(q['h']); a=P-(q['x'],q['y']); d=np.hypot(*a.T); k=int(d.argmin())
        if d[k]>3.6 or k<2 or k>len(P)-3: continue
        h=ND.head(P)[k]; f=1 if math.cos(h-q['h'])>0 else -1
        if abs(math.sin(h-q['h']))>.6: continue
        t=f*(-a[k][0]*s+a[k][1]*c); w=q['wid']/2+half+.4-t
        if w>0: s_=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; z=np.clip((q['len']/2+15-np.abs(s_-s_[k]))/13,0,1); z=z*z*(3-2*z); H=ND.head(P); P=P+np.c_[-np.sin(H),np.cos(H)]*(w*z)[:,None]
    return P
ISLE=[]
def solve(T0,c,rho,L,Wd,wb,rmin,fix0,fix1,mg=.35,soft=.6,its=220):
    """smooth path near T0 (1 m steps): body L x Wd clear of the kerbs by mg, its middle at least rho from c; the first and last metres stay where they are"""
    P=T0.copy(); n=len(P); w=np.full(n,soft); w[:fix0]=400; w[n-fix1:]=400; sh=np.zeros_like(P); g=np.ones(n); bx=np.linspace(-L/2,L/2,5); lx=np.r_[bx,bx]; ly=np.r_[np.full(5,Wd/2),np.full(5,-Wd/2)]; ii=np.arange(n); free=np.ones(n); e_=np.minimum(np.arange(n)-fix0,n-1-fix1-np.arange(n)); free=np.clip(e_/(9. if wb>4 else 2.),0,1)
    old=ND.WB; ND.WB=wb
    for it in range(its):
        H=ND.sweep(P); cs,sn=np.cos(H)[:,None],np.sin(H)[:,None]; X=P[:,:1]+cs*lx-sn*ly; Y=P[:,1:]+sn*lx+cs*ly; v,gx,gy=F(X.ravel(),Y.ravel()); v=v.reshape(X.shape); gx=gx.reshape(X.shape); gy=gy.reshape(X.shape); m=np.clip(mg-v,0,2); pu=np.zeros_like(P)
        for sd in(slice(0,5),slice(5,10)): k=np.argmax(m[:,sd],1); pu+=np.c_[gx[:,sd][ii,k],gy[:,sd][ii,k]]*m[:,sd][ii,k][:,None]
        a=P-c; d=np.hypot(*a.T); z=np.clip(rho-d,0,2)*(.35 if wb>4 else 1); pu+=a/np.maximum(d,.05)[:,None]*z[:,None]
        pu=np.c_[ND.gaussian_filter1d(pu[:,0],1.2),ND.gaussian_filter1d(pu[:,1],1.2)]*free[:,None]; sh=sh*.985+pu*.6/np.maximum(w,.3)[:,None]*(w<9)[:,None]
        P=ND.smooth(T0+sh,w,5. if wb<4 else 40.,16. if wb<4 else 260.,g)
        ds=np.hypot(*np.diff(P,axis=0).T); hh=np.unwrap(np.arctan2(*np.diff(P,axis=0).T[::-1])); kk=np.r_[0,np.abs(np.diff(hh))/np.maximum((ds[1:]+ds[:-1])/2,.05),0]; ti=kk>1/rmin
        if ti.any() and it<its-20: g=np.minimum(g*(1+.1*np.clip(ND.gaussian_filter1d(ti.astype(float),2)*3,0,1)),200)
    global WORST
    H=ND.sweep(P); cs,sn=np.cos(H)[:,None],np.sin(H)[:,None]; v,_,_=F((P[:,:1]+cs*lx-sn*ly).ravel(),(P[:,1:]+sn*lx+cs*ly).ravel()); ND.WB=old; k=fix0+int(v.reshape(n,-1)[fix0:n-fix1].min(1).argmin()); WORST=P[k].round(1)
    return P,float(v.reshape(n,-1)[fix0:n-fix1].min()),float(np.hypot(*(P-c).T).min()),float(1/max(kk[2:-2].max(),1e-6))
def drives(D):
    note={}; ISLE[:]=W_.sv.isl
    for id,r in D.items():
        Q=xy(r['line']); marks=[*r['stops'],*[a for a,_ in r['limit']]]; G=LineString(Q); pts=[G.interpolate(s/10) for s in marks]; ch=False
        for m in MINIS:
            c=np.array(m['c']); G=LineString(Q)
            if G.distance(Point(c))>9: continue
            s=G.project(Point(c)); lo,hi=max(0,s-m.get('win',34)),min(G.length,s+m.get('win',34)); st=[G.project(p) for p in pts[:len(r['stops'])]]
            lo=max([lo]+[u+3 for u in st if u<s-6]); hi=min([hi]+[u-12 for u in st if u>s+18])       # stops stay as they are
            P,_=ND.resample(np.array(shapely.ops.substring(G,lo,hi).coords)); best=None
            for rho in([m['r']+1.5,m['r']+1.1,m['r']+.7,m['r']+.3,m['r']-.2,m['r']-.6,.6] if not m.get('post') else [m['r']+1.5,m['r']+1.1,m['r']+.6,m['r']+.1,2.2,1.9]):
                T=ND.resample(keepleft(round_(P,c,rho),ND.WID/2))[0]; q=solve(T,c,rho,ND.LEN,ND.WID,ND.WB,ND.RMIN,9,9,mg=.4); e=max(0,.15-q[1])*9+max(0,ND.RMIN-.3-q[3])*1.+max(0,m['r']+1.3-q[2])*.35
                k=int(np.argmin(np.hypot(*(q[0]-c).T))); a=ND.head(q[0]); e+=0 if math.sin(a[k])*(q[0][k][0]-c[0])-math.cos(a[k])*(q[0][k][1]-c[1])<0 else 3
                if best is None or e<best[0]-.02: best=(e,rho,*q,WORST)
                if best[0]<.05: break
            e,rho,N,cl,dc,rr,_=best; a=ND.head(N); k=int(np.argmin(np.hypot(*(N-c).T))); left=math.sin(a[k])*(N[k][0]-c[0])-math.cos(a[k])*(N[k][1]-c[1])<0
            print(f"  {id:8s} {m['name'][:26]:26s} s {s:7.0f}  middle passes {dc:4.2f} m from the centre, {'left' if left else 'RIGHT'}, kerb {cl:5.2f} at {best[-1]}, radius {rr:4.1f}"); note[id,m['name']]=(dc,cl,rr,left)
            A=np.array(shapely.ops.substring(G,0,lo).coords) if lo>0 else np.zeros((0,2)); B=np.array(shapely.ops.substring(G,hi,G.length).coords); Q=np.r_[A[:-1],N,B[1:]]; ch=True
        if ch:
            G=LineString(LineString(Q).simplify(.02).coords); z=[dm(G.project(p)) for p in pts]; k=len(r['stops']); r['line']=[dm(v) for p in G.coords for v in p]; r['stops']=z[:k]; r['limit']=[[a,b[1]] for a,b in zip(z[k:],r['limit'])]
    return note
def lanes(T,D):
    """approach and exit lanes, then the movements"""
    ln={}; own={}
    for f,t in T.items():
        for l in t['lanes']: ln[l[0]]=l; own[l[0]]=f
    line=lambda l:np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10
    BL=[ND.resample(xy(r['line']))[0] for r in D.values()]; done=set(); new={}; bent={}
    def busnear(p,h,lim=1.9):
        """the bus line that crosses near p in direction h"""
        b=None
        for Q in BL:
            d=np.hypot(*(Q-p).T); k=int(np.argmin(d))
            if 2<k<len(Q)-2 and d[k]<lim:
                q=Q[k+1]-Q[k-1]
                if (q[0]*math.cos(h)+q[1]*math.sin(h))/np.hypot(*q)>.8 and (b is None or d[k]<b[0]): b=(d[k],Q,k)
        return b
    for m in MINIS:
        c=np.array(m['c'])
        for kind,i,gi,*fr in [('in',*a) for a in m.get('app',())]+[('out',*a) for a in m.get('out',())]:
            l=ln[i]; P=line(l); q0,q1=np.array(m['gl'][gi][0]),np.array(m['gl'][gi][-1]); u=(q1-q0)/np.hypot(*(q1-q0)); G=LineString(P); full=G.length
            if kind=='in': p=q0+(q1-q0)*fr[0]; hd=math.atan2(c[1]-p[1],c[0]-p[0]); hd=max((math.atan2(u[0],-u[1]),math.atan2(-u[0],u[1])),key=lambda a:math.cos(a-hd))
            else:                                               # the other half, beyond the refuge
                t=np.arange(-.4,6,.1); v,_,_=F(q0[0]-u[0]*t,q0[1]-u[1]*t); k=np.where(v<0)[0]; e=float(t[k[-1]])+.1 if len(k) and t[k[-1]]<2.6 else .1
                b=q0-u*max(e,1.5); d=rays(b,-u); p=b-u*min(d/2,1.9); hd=math.atan2(p[1]-c[1],p[0]-c[0]); hd=max((math.atan2(u[0],-u[1]),math.atan2(-u[0],u[1])),key=lambda a:math.cos(a-hd))
            bus=busnear(p,hd,1.9 if kind=='in' else 2.7); A=None
            if full<12:                                          # a short piece between two junctions
                o=next((line(x)[-1] for x in ln.values() if any(a[0]==i for a in x[9])),P[0]) if kind=='in' else line(ln[l[9][0][0]])[0]; e1=bus[1][bus[2]] if bus else p; e2=bus[1][bus[2]+(-4 if kind=='in' else 4)] if bus else e1+(o-e1)*.6
                new[i]=np.array([e2,e1] if kind=='in' else [e1,e2]); print(f'   lane {i} {kind} short'); continue
            w=min(34.,full-.5)
            if kind=='in':
                back=G.interpolate(full-w); S=np.array(shapely.ops.substring(G,0,full-w).coords)
                if bus: _,Q,k=bus; j=max(0,k-int(w)-2); A=Q[j:k+1]
                e1=p if not bus else Q[k]
                base=np.array([back.x,back.y])
                n=int(np.hypot(*(e1-base)))+1; raw=np.array([G.interpolate(full-w+v).coords[0] for v in np.linspace(0,w,n+1)]); z=np.linspace(0,1,n+1); z=z*z*(3-2*z); near=np.clip((np.linspace(0,1,n+1)*w-(w-16))/8,0,1)
                T0=raw+(e1-raw[-1])*z[:,None]
                if bus:                                          # on the bus line for the last stretch
                    qq=LineString(A); on=np.array([qq.interpolate(qq.project(Point(v))).coords[0] for v in T0]); T0=T0*(1-near[:,None])+on*near[:,None]; T0[-1]=e1
                ext=np.array([e1+np.array([math.cos(hd),math.sin(hd)])*v for v in range(1,5)]) if not bus else Q[k+1:k+5]; T0=ND.resample(np.r_[T0,ext])[0]
                N,cl,dc,rr=solve(T0,c,0.,4.4,1.9,2.7,7.,2,5,mg=.35,soft=2.,its=120); k=int(np.argmin(np.hypot(*(N-e1).T))); N=N[:k+1]; N[-1]=e1; N=np.r_[S[:-1],N]
            else:
                on=G.interpolate(w); S=np.array(shapely.ops.substring(G,w,full).coords); e1=p if not bus else bus[1][bus[2]]; base=np.array([on.x,on.y])
                n=int(np.hypot(*(e1-base)))+1; raw=np.array([G.interpolate(v).coords[0] for v in np.linspace(0,w,n+1)]); z=np.linspace(1,0,n+1); z=z*z*(3-2*z); near=np.clip((16-np.linspace(0,1,n+1)*w)/8,0,1); T0=raw+(e1-raw[0])*z[:,None]
                if bus: _,Q,k=bus; qq=LineString(Q[k:k+int(w)+3]); q_=np.array([qq.interpolate(qq.project(Point(v))).coords[0] for v in T0]); T0=T0*(1-near[:,None])+q_*near[:,None]; T0[0]=e1
                ext=np.array([e1-np.array([math.cos(hd),math.sin(hd)])*v for v in range(4,0,-1)]) if not bus else Q[max(0,k-4):k]; T0=ND.resample(np.r_[ext,T0])[0]
                N,cl,dc,rr=solve(T0,c,0.,4.4,1.9,2.7,7.,5,2,mg=.35,soft=2.,its=120); k=int(np.argmin(np.hypot(*(N-e1).T))); N=N[k:]; N[0]=e1; N=np.r_[N,S[1:]]
            print(f"   lane {i} {kind:3s} {'on the bus line' if bus else 'own'} end moved {math.dist(e1,P[-1] if kind=='in' else P[0]):.1f} m, kerb {cl:.2f} at {WORST}, radius {rr:.1f}")
            new[i]=np.array(LineString(N).simplify(.03).coords)
    for i,N in new.items():
        l=ln[i]; A=LineString(line(l)); B=LineString(N)
        for k in(10,11,12):
            if l[k]: l[k]=[[*q[:-1],dm(min(B.length,B.project(A.interpolate(q[-1]/10))))] for q in l[k]]
        q=[dm(v) for v in N.ravel()]; l[8]=q[:2]+[q[j]-q[j-2] for j in range(2,len(q))]; done.add(own[i])
    for a,b,id in FOLLOW:                                          # a movement laid on the bus line, with the lanes on either side of it
        Q=LineString(xy(D[id]['line'])); P,R=LineString(line(ln[a])),LineString(line(ln[b])); u,v=Q.project(Point(P.coords[-1])),Q.project(Point(R.coords[0]))
        def onto(G,rev):
            n=int(min(45,G.length)); o=[]
            for x in np.linspace(0,G.length,max(3,int(G.length/2)+1)):
                p=G.interpolate(x); d=x if rev else G.length-x; z=np.clip((40-d)/22,0,1); z=z*z*(3-2*z); q=Q.interpolate(Q.project(p)); o.append((p.x*(1-z)+q.x*z,p.y*(1-z)+q.y*z))
            return LineString(o).simplify(.03)
        for i,G,H in((a,P,onto(P,False)),(b,R,onto(R,True))):
            l=ln[i]
            for k in(10,11,12):
                if l[k]: l[k]=[[*q[:-1],dm(H.project(G.interpolate(q[-1]/10)))] for q in l[k]]
            q=[dm(x) for c in H.coords for x in c]; l[8]=q[:2]+[q[j]-q[j-2] for j in range(2,len(q))]; done.add(own[i]); new[i]=H
        w=[int(round(x*100)) for c in [H0 for H0 in [line(ln[a])[-1]]]+[Q.interpolate(x).coords[0] for x in np.arange(u+1,v-.5,1.5)]+[line(ln[b])[0]] for x in c]
        for q in ln[a][9]:
            if q[0]==b: q[4:]=[w[:2]+[w[j]-w[j-2] for j in range(2,len(w))]]; print('   on the bus line:',a,b,'gap %.1f m'%(v-u))
    for l in ln.values():                                          # drawn turns whose lanes have moved since: the plain curve again
        for q in l[9]:
            if len(q)>4:
                v=np.cumsum(np.array(q[4],float).reshape(-1,2),axis=0)/100
                if math.dist(v[0],line(l)[-1])>.3 or math.dist(v[-1],line(ln[q[0]])[0])>.3: print('   plain curve again:',l[0],q[0]); del q[4:]; done.add(own[l[0]])
    turns=[]
    for m in MINIS:
        c=np.array(m['c'])
        outs={o[0] for o in m.get('out',())}
        for i,*_ in m.get('app',()):
            l=ln[i]
            for q in l[9]:
                if q[0] not in outs: print('   odd movement',i,q[:4]); continue
                P,R=line(l),line(ln[q[0]]); a=ND.resample(P)[0][-10:]; b=ND.resample(R)[0][:10]; lone=min(len(a),9); lb=min(len(b),9)
                gap=ND.resample(np.array([a[-1],b[0]]))[0]; best=None
                bus=None
                for Q in BL:                                      # the bus makes this movement: follow it as far as the dome allows
                    d0=np.hypot(*(Q-a[-1]).T); d1=np.hypot(*(Q-b[0]).T); k0,k1=int(d0.argmin()),int(d1.argmin())
                    if d0[k0]<.6 and d1[k1]<.6 and 0<k1-k0<40: bus=Q[k0+1:k1]
                for rho in(m['r']+2.2,m['r']+1.9,m['r']+1.6,m['r']+1.3,m['r']+.8,m['r']+.6):
                    for src in([bus,gap[1:-1]] if bus is not None and len(bus) else [gap[1:-1]]):
                        T0=round_(np.r_[a,src,b],c,rho); s=solve(ND.resample(T0)[0],c,rho,4.4,1.85,2.7,5.2,len(a)-1,len(b)-1,mg=.3,soft=.8 if src is not bus else 2.); e=max(0,.15-s[1])*9+max(0,5.-s[3])*.6+max(0,m['r']+1.9-s[2])*2+(0 if src is bus else .1)
                        if best is None or e<best[0]-.02: best=(e,rho,*s,WORST)
                    if best[0]<.05: break
                e,rho,N,cl,dc,rr,wo=best; k0,k1=int(np.argmin(np.hypot(*(N-a[-1]).T))),int(np.argmin(np.hypot(*(N-b[0]).T))); W=np.r_[a[-1:],N[k0+1:k1],b[:1]]; W=np.array(LineString(W).simplify(.02).coords)
                v=[int(round(x*100)) for x in W.ravel()]; q[1:]=[q[1],4,2,v[:2]+[v[j]-v[j-2] for j in range(2,len(v))]]; done.add(own[i]); turns.append((i,q[0]))
                dv=np.abs([LineString(bus).distance(Point(x)) for x in W]).max() if bus is not None and len(bus)>1 else -1
                print(f"   turn {i}->{q[0]} {'slru'[q[1]]} car's middle {dc:.2f} m from the centre (dome {m['r']}), kerb {cl:.2f} at {wo}, radius {rr:.1f}, off the bus line {dv:.1f}")
    return done,sorted(new),turns
# Hill Street has a signalled crossing 40 m up the road (OpenStreetMap; photographs of 2021), not signals at Bridge Street; Waldegrave Road, Strawberry Hill has a zebra; the zebra of Waldegrave Road, Teddington goes between its two refuges
PELICAN=dict(sig=9,cross=21,at=(1702.0,3170.6),name='Hill Street crossing',lanes=(5187,5188))
ZEBRA=[dict(cross=20,at=(-206.0,1026.1),lanes=(7780,7781)),dict(cross=116,at=(-255.5,-342.5),lanes=(1812,1813))]
def places(T,D,D0,ref):
    """index, furniture and parked cars"""
    ix=json.load(gzip.open(os.path.join(ref or ROOT,'game/data/net/index.json.gz'))); X,S=ix['crossings'],ix['signals']; ln={l[0]:(f,l) for f,t in T.items() for l in t['lanes']}; dirty=set()
    line=lambda l:np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10
    gone={PELICAN['cross'],*(z['cross'] for z in ZEBRA)}; mine={i:z for z in[PELICAN,*ZEBRA] for i in[z['cross']]}
    for i,(f,l) in ln.items():
        if l[10] and any(a[0]==PELICAN['sig'] for a in l[10]): l[10]=[a for a in l[10] if a[0]!=PELICAN['sig']] or 0; dirty.add(f)
        if l[11] and any(a[0] in gone for a in l[11]): l[11]=[a for a in l[11] if a[0] not in gone] or 0; dirty.add(f)
    heads=[]; posts=[]; geo={}
    for i,z in mine.items():
        g=LineString(line(ln[z['lanes'][1]][1])); p=np.array(z['at']); u=g.project(Point(p)); a,b=g.interpolate(u-2),g.interpolate(u+2); h=math.atan2(b.y-a.y,b.x-a.x); L=np.array([-math.sin(h),math.cos(h)]); l,r=rays(p,L),rays(p,-L); p=p+L*(l-r)/2; w=l+r; geo[i]=(p,h,w)
        sg='sig' in z; X[i]=[round(p[0],2),round(p[1],2),round(h,2),3.0 if sg else 3.4,round(w,1),int(sg),z['sig'] if sg else -1]
        for k in z['lanes']:
            f,m=ln[k]; g=LineString(line(m)); s=g.project(Point(p)); m[11]=sorted((m[11] or [])+[[i,dm(s)]],key=lambda q:q[1]); dirty.add(f)
        if sg:
            o=S[z['sig']]; hl,sl=[],[]
            for hd in(h,h+math.pi):
                fw=np.array([math.cos(hd),math.sin(hd)]); lf=np.array([-fw[1],fw[0]]); q=p-fw*4.4+lf*w/4; sl.append([round(q[0],2),round(q[1],2),round(math.remainder(hd,2*math.pi),2),0,round(w/2,1)]); back=round(math.remainder(hd+math.pi,2*math.pi),2)
                for e,far in((p-fw*2.4+lf*(w/2+.6),0),(p+fw*2.4-lf*(w/2+.6),1)): hl.append([round(e[0],2),round(e[1],2),back,0,2 if far else 1]); posts.append(['signal',round(e[0],2),round(e[1],2),back,{'id':z['sig'],'group':0,**({'far':True} if far else {'ped':True})}])
                for k in z['lanes']:
                    f,m=ln[k]; g=LineString(line(m)); s=g.project(Point(q)); a,b=g.interpolate(s-1),g.interpolate(s+1)
                    if (b.x-a.x)*fw[0]+(b.y-a.y)*fw[1]>0: m[10]=sorted((m[10] or [])+[[z['sig'],0,dm(s)]],key=lambda v:v[2])
            S[z['sig']]=[z['name'],round(p[0],2),round(p[1],2),'crossing',1,1,[30],o[7],hl,sl]
        else:
            for sd in(1,-1): e=p+L*sd*(w/2+.55); posts.append(['belisha',round(e[0],2),round(e[1],2),round(math.remainder(h+(-math.pi/2 if sd>0 else math.pi/2),2*math.pi),2),{'id':i}])
    print('crossings',{i:([float(v) for v in X[i][:2]],X[i][4]) for i in mine})
    # everything along the routes: where it was, on the new line
    for id,r in ix['routes'].items():
        A,B=LineString(xy(D0[id]['line'])),LineString(xy(D[id]['line'])); u=np.arange(0,B.length,1.); PB=shapely.get_coordinates(shapely.line_interpolate_point(B,u)); last=[0]
        def at(s):
            p=A.interpolate(s/10); d=np.hypot(PB[:,0]-p.x,PB[:,1]-p.y)+np.abs(u-s/10)*.01; k=u[d.argmin()]; v=np.linspace(max(0,k-2),min(B.length,k+2),81); q=shapely.distance(shapely.line_interpolate_point(B,v),p); return dm(v[q.argmin()])
        if B.length!=A.length or D[id]['line']!=D0[id]['line']:
            for k in('sig','cross'):
                for x in r[k]: x[0]=at(x[0])
        r['stops']=[[s,x[1]] for s,x in zip(D[id]['stops'],r['stops'])]
        r['sig']=[x for x in r['sig'] if x[1]!=PELICAN['sig']]; r['cross']=[x for x in r['cross'] if x[1] not in mine]
        for i,(p,h,w) in geo.items():
            if B.distance(Point(p))>w/2+.5: continue
            s=B.project(Point(p)); a,b=B.interpolate(s-1),B.interpolate(s+1); hh=math.atan2(b.y-a.y,b.x-a.x)
            if abs(math.sin(hh-h))>.5: continue
            r['cross'].append([dm(s),i])
            if 'sig' in mine[i]: r['sig'].append([dm(s-4.4),mine[i]['sig'],0])
        r['sig'].sort(key=lambda x:x[0]); r['cross'].sort(key=lambda x:x[0])
    ix['minis']=[dict(x=m['c'][0],y=m['c'][1],r=m['r'],**({'post':m['post']} if m.get('post') else {})) for m in MINIS]; save('game/data/net/index.json.gz',ix)
    # posts and cars that now stand on the road, or whose crossing went
    BT=W_.btree if hasattr(W_,'btree') else (W_.buildings(),W_.btree)[1]; by={}; LT=STRtree([LineString(line(l)) for _,l in ln.values()]); LG=[LineString(line(l)) for _,l in ln.values()]; near=lambda x,y,r:any(math.hypot(x-m['c'][0],y-m['c'][1])<r for m in SITES)
    def out(x,y,to):
        for _ in range(6): v,gx,gy=F(np.array([x]),np.array([y])); e=float(v[0])-to; x-=float(gx[0])*e; y-=float(gy[0])*e
        return x,y,float(F(np.array([x]),np.array([y]))[0][0])
    B=[]                                                       # outline of every bus body on its way through
    for r in D.values():
        Q,_=ND.resample(xy(r['line'])); X,Y,_=ND.body(Q,ND.sweep(Q)); B.append(np.c_[X.ravel(),Y.ravel()])
    B=np.vstack(B); B=cKDTree(B[[any(math.hypot(x-m['c'][0],y-m['c'][1])<90 for m in SITES) for x,y in B]]) 
    for f,t in T.items():
        for cx,cy,L in t['furn']:
            n=len(L); L[:]=[r for r in L if not(isinstance(r[-1],dict) and (r[0] in('signal','signalped') and r[-1].get('id')==PELICAN['sig'] or r[0]=='belisha' and r[-1].get('id') in mine))]
            if len(L)!=n: dirty.add(f)
            for r in list(L):
                if not near(r[1],r[2],75) or r[0]=='belisha' or r[0] in('signal','signalped') and math.hypot(r[1]-432,r[2]+127)<75: continue      # the posts of the crossroads were placed by hand
                v=float(F(np.array([r[1]]),np.array([r[2]]))[0][0])
                tight=B.query([r[1],r[2]])[0]<.95
                if v<-.25 and not(tight and v>-1.1): continue
                x,y,e=out(r[1],r[2],-1.1 if tight else -.6); d=math.hypot(x-r[1],y-r[2]); bad=e>-.35 or d>6.5 or r[0]=='guardrail' or BT.query(Point(x,y).buffer(.2),'intersects').size; print('   ','away' if bad else 'back %.1f m'%d,r[0],r[1:3]); dirty.add(f)
                if bad: L.remove(r)
                else: r[1],r[2]=round(x,2),round(y,2)
            for q in posts:
                if B.query([q[1],q[2]])[0]<.8 and not q[0].startswith('_'): x,y,e=out(q[1],q[2],-1.); q[1],q[2]=round(x,2),round(y,2)
            for q in list(posts):
                if cx*250<=q[1]<cx*250+250 and cy*250<=q[2]<cy*250+250: L.append(q); posts.remove(q); dirty.add(f)
        for cx,cy,L in t['park']:
            for r in list(L):
                x,y=r[0]/10,r[1]/10
                if not near(x,y,70): continue
                v=float(F(np.array([x]),np.array([y]))[0][0]); d0=min([LG[j].distance(Point(x,y)) for j in LT.query(Point(x,y).buffer(4))],default=9)
                if .6<v<1.9 and d0>2.1: continue
                a,b,e=out(x,y,1.1); d=min([LG[j].distance(Point(a,b)) for j in LT.query(Point(a,b).buffer(4))],default=9); ok=d>2.1 and abs(e-1.1)<.2 and math.hypot(a-x,b-y)<7; print('    parked car',(x,y),'moved %.1f m'%math.hypot(a-x,b-y) if ok else 'away'); dirty.add(f)
                if ok: r[0],r[1]=dm(a),dm(b)
                else: L.remove(r)
    if posts: print('   no cell for',posts)
    return dirty
def main(ref=None):
    global F,W_
    W=W_=World(); ND.junctions(W); R0=ND.road; PT=[Polygon(np.array(q,float).reshape(-1,2)/10).buffer(0) for q in load('game/data/net/patch.json.gz')]; TT=STRtree(PT)
    def road(W,b):                                            # with the slivers the bus lines were given before
        g=R0(W,b); k=TT.query(shapely.box(*b)); g=shapely.union_all([g,*[PT[i] for i in k]]).difference(W.sv.U) if len(k) else g; return shapely.MultiPolygon([g]) if g.geom_type=='Polygon' else g
    ND.road=road; F=ND.Sdf(W); D=json.load(gzip.open(os.path.join(ref,D2))) if ref else load(D2); D0=json.loads(json.dumps(D)); print('bus lines'); drives(D); save(D2,D)
    fs=sorted(glob.glob(os.path.join(ROOT,'game/data/net/t_*.json.gz'))); T={f:json.load(gzip.open(f)) for f in fs}; print('lanes'); done,nl,tn=lanes(T,D); print('lanes changed',nl); print('turns',len(tn)); done|=places(T,D,D0,ref)
    for f in done: save(os.path.relpath(f,ROOT),T[f])
if __name__=='__main__': main(*sys.argv[1:2])

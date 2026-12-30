"""Stage 1 of the net bake: the path a careful driver takes along each route direction.
python3 tools/net_drives.py [route ids]   writes game/data/drives.json.gz and prints the swept-path check ('patch' only redoes the extra carriageway)."""
import sys,time
from net_common import *
from scipy.ndimage import distance_transform_edt,gaussian_filter1d
from scipy.linalg import solveh_banded
LEN,WID,WB=10.8,2.55,5.6                                        # bus body and wheelbase; origin midway along the wheelbase
MINI=70                                                          # islands smaller than this (m2) are painted mini-roundabouts: a bus may overrun them
TRUST=float(os.environ.get("TRUST",30))                                     # how freely the path may leave the lane centre at corners
HOLD=[(1870,3485,45),(3522,-5861,60)]             # small triangles a bus must not be pushed round the wrong side of
RMIN=8.8                                                         # tightest the origin can turn
FILLET=3.0                                                       # kerb radius the ground gives sharp junction corners
class Sdf:
    """signed distance to the edge of the carriageway, + inside, on lazily built tiles"""
    T,PAD,R=64,8,.25
    def __init__(f,W): f.W=W; f.ix={}; f.a=[]
    def tile(f,k):
        T,P,R=f.T,f.PAD,f.R; x0,y0=k[0]*T-P,k[1]*T-P; n=int((T+2*P)/R); S=4
        im=Image.new('1',(n*2,n*2)); d=ImageDraw.Draw(im)
        for q in getattr(road(f.W,(x0-2,y0-2,x0+T+2*P+2,y0+T+2*P+2)),'geoms',[]):
            if q.geom_type!='Polygon': continue
            c=lambda r:[((x-x0)/R*2-.5,(y-y0)/R*2-.5) for x,y in r.coords]
            d.polygon(c(q.exterior),fill=1)
            for h in q.interiors: d.polygon(c(h),fill=0)
        m=np.asarray(im); e=(distance_transform_edt(m)-distance_transform_edt(~m))*R/2
        return ((e[::2,::2]+e[1::2,::2]+e[::2,1::2]+e[1::2,1::2])/4).astype(np.float32)
    def __call__(f,x,y):
        """value and gradient"""
        T,P,R=f.T,f.PAD,f.R; kx=np.floor(x/T).astype(int); ky=np.floor(y/T).astype(int); key=kx*100000+ky
        u,inv=np.unique(key,return_inverse=True); sl=np.empty(len(u),int)
        for j,q in enumerate(u):
            if q not in f.ix: a=np.argmax(key==q); f.ix[q]=len(f.a); f.a.append(f.tile((kx[a],ky[a])))
            sl[j]=f.ix[q]
        v=np.empty(len(x)); gx=np.empty(len(x)); gy=np.empty(len(x)); order=np.argsort(inv,kind='stable'); cut=np.searchsorted(inv[order],np.arange(len(u)+1))
        for j in range(len(u)):
            o=order[cut[j]:cut[j+1]]; A=f.a[sl[j]]; s=(x[o]-kx[o]*T+P)/R-.5; t=(y[o]-ky[o]*T+P)/R-.5
            i,k=s.astype(int),t.astype(int); a,b=s-i,t-k; p,q,r,w=A[k,i],A[k,i+1],A[k+1,i],A[k+1,i+1]
            v[o]=(p*(1-a)+q*a)*(1-b)+(r*(1-a)+w*a)*b
            G=2; c=lambda di,dk:A[k+dk,i+di]
            gx[o]=c(G,0)-c(-G,0); gy[o]=c(0,G)-c(0,-G)
        n=np.hypot(gx,gy)+1e-6; return v,gx/n,gy/n
# hand-drawn centrelines where the source is a tangle of service links: route -> points in order
OVER={'285-in':[[(2150,-1982.9),(2134,-1983.6),(2126,-1984.2),(2120,-1984.6),(2090,-1984.8)],[(-3066,549.5),(-3080,551),(-3089,547),(-3094.5,539),(-3097.5,531),(-3103,525.5),(-3110,526),(-3114,532),(-3114,541),(-3112.5,551),(-3115,561),(-3123,570),(-3134,577)]]}
# outbound past the mini roundabout at s 5275: the mapped line goes round it on the wrong side
# left out of King Street, swinging wide of the corner and then between the refuge and the kerb
LEFT=[(57.0,1726.0),(50.6,1723.9),(45.8,1721.6),(42.7,1718.6),(41.3,1714.8),(41.3,1710.9),(42.0,1708.0),(42.7,1705.3),(43.1,1702.8),(43.2,1699.5),(42.9,1695.2),(42.1,1690.9),(41.4,1687.7)]
PAST=[(-260.7,-381.6),(-266.4,-386.9),(-271.4,-391.4),(-276.4,-395.9),(-281.8,-400.9),(-286.3,-405.0),(-290.4,-408.1),(-294.6,-410.5),(-300.6,-412.2),(-306.4,-413.6),(-312.9,-414.7),(-317.9,-415.9),(-320.7,-417.0),(-323.6,-418.2),(-326.4,-419.4),(-328.9,-420.3)]
BRIDGE=[(-865.6, -2983.2), (-855.6, -2961.4), (-843.0, -2934.2), (-832.6, -2911.5), (-823.8, -2892.4)]     # Hampton Court Bridge, inbound: along the left lane of the real four-lane road, not the stand-in line the route is matched to
def past(W):
    OVER.setdefault('R68-in',[]).append(BRIDGE)
    for k in('R68-out','281-in','285-in','33-in'): OVER.setdefault(k,[]).append(PAST)
    for k in('R68-out','33-in'): OVER.setdefault(k,[]).append(LEFT)
def road(W,b):
    """drivable surface: carriageway, small islands filled, sharp junction corners eased"""
    s=W.surface((b[0]-12,b[1]-12,b[2]+12,b[3]+12)); out=[]
    for q in getattr(s,'geoms',[s]):
        if q.is_empty or q.geom_type!='Polygon': continue
        out.append(Polygon(q.exterior,[h for h in q.interiors if (a:=Polygon(h)).area>MINI or not W.ringt.query(a,'intersects').size]))
    s=shapely.union_all(out)
    if FILLET:                                                   # only next to real junction nodes, so medians stay
        J=[p for p in W.jn.query(box(*b).buffer(12))]
        if J: z=shapely.union_all([W.jp[i].buffer(13) for i in J]); f=s.buffer(FILLET,quad_segs=4).buffer(-FILLET,quad_segs=4).intersection(z); s=shapely.union_all([s,Polygon() if f.is_empty else f])
    if s.intersects(W.sv.U): s=s.difference(W.sv.U)                # refuges stand, however small
    return shapely.geometry.MultiPolygon([s]) if s.geom_type=='Polygon' else s
def junctions(W):
    deg=collections.defaultdict(set); at={}
    for l in W.links.values():
        if W.tag(l[0]).get('highway') in('track',): continue
        a=xy(l[4]); deg[l[1]].add(l[0]); deg[l[2]].add(l[0]); at[l[1]]=a[0]; at[l[2]]=a[-1]
    W.ringt=STRtree([LineString(xy(l[4])).buffer(6) for l in W.links.values() if W.tag(l[0]).get('junction') in('roundabout','circular')] or [Point(0,0)])
    W.deg=deg; W.at=at; W.jp=[Point(at[n]) for n in deg if len(deg[n])>2]; W.jn=STRtree(W.jp)
def resample(P,step=1.):
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; n=max(2,int(round(d[-1]/step))); s=np.linspace(0,d[-1],n+1)
    return np.c_[np.interp(s,d,P[:,0]),np.interp(s,d,P[:,1])],s
def head(P,k=1):
    q=np.r_[P[:1]-(P[1:2]-P[:1])*np.arange(k,0,-1)[:,None],P,P[-1:]+(P[-1:]-P[-2:-1])*np.arange(1,k+1)[:,None]]
    d=q[2*k:]-q[:-2*k]; return np.arctan2(d[:,1],d[:,0])
def smooth(T,w,a,b,g=None):
    """min sum w|P-T|^2 + a|D2 P|^2 + b|D3 P|^2; g = extra stiffness per point"""
    n=len(T); B=np.zeros((4,n)); B[3]=w; g=np.ones(n) if g is None else g
    for c,k in((np.array([1,-2,1.]),a),(np.array([-1,3,-3,1.]),b)):
        m=len(c); q=k*g[m//2:m//2+n-m+1]
        for i in range(m):
            for j in range(i,m): B[3-(j-i),j:n-(m-1-j)]+=q*c[i]*c[j]
    return solveh_banded(B,w[:,None]*T)
def sweep(P):
    """heading of the body when the origin follows P: the rear axle trails it"""
    n=len(P); h=np.empty(n); h[0]=math.atan2(*(P[1]-P[0])[::-1]); rx,ry=P[0]-WB/2*np.array([math.cos(h[0]),math.sin(h[0])]); X,Y=P[:,0].tolist(),P[:,1].tolist()
    a=h[0]
    for i in range(1,n):
        # rear axle rolls along its own heading until it is WB/2 behind the new origin
        dx,dy=X[i]-rx,Y[i]-ry; c,s=math.cos(a),math.sin(a); u=dx*c+dy*s; v=dy*c-dx*s; q=max(0,(WB/2)**2-v*v)
        m=u-math.sqrt(q); rx+=m*c; ry+=m*s; a=math.atan2(Y[i]-ry,X[i]-rx); h[i]=a
    return h
BX=np.r_[np.linspace(-LEN/2,LEN/2,7)]
def body(P,h,grow=0):
    """outline samples: arrays (n,k) of x,y and which side they are on (+1 left)"""
    lx=np.r_[BX,BX]; ly=np.r_[np.full(7,WID/2+grow),np.full(7,-WID/2-grow)]; c,s=np.cos(h)[:,None],np.sin(h)[:,None]
    return P[:,:1]+c*lx-s*ly,P[:,1:]+s*lx+c*ly,np.sign(ly)
def base(W,r):
    """centreline, wanted lateral offset and trust along the route"""
    pts=[];off=[];lim=[];wid=[];node=[]; L=0; K=r['links']; r=dict(r)
    for q in range(len(K)-1):                                    # the matched line doubles back at a terminus: carry straight on instead
        if K[q][1]==-K[q+1][1] and q>len(K)-6:
            i=K[q][1]; l=W.links[abs(i)]; a=xy(l[4])[::1 if i>0 else -1]; nd=l[2] if i>0 else l[1]; best=None
            for j in W.deg[nd]-{abs(i)}:
                m=W.links[j]; e=1 if m[1]==nd else -1; b=xy(m[4])[::e]; c=np.dot(a[-1]-a[-2],b[1]-b[0])/np.linalg.norm(a[-1]-a[-2])/np.linalg.norm(b[1]-b[0])
                if best is None or c>best[0]: best=(c,j*e)
            r['links']=K[:q+1]+([[K[q+1][0],best[1]]] if best and best[0]>.7 else []); break
    for q,(s0,i) in enumerate(r['links']):
        l=W.links[abs(i)]; a=xy(l[4])[::1 if i>0 else -1]; t=W.tag(i); d=1 if i>0 else -1
        # a lane further right for a right turn off a multi-lane approach
        k=0; n,_,_=split(t,d)
        if n>1 and not t.get('junction'):
            x=0; z=q
            while z+1<len(r['links']) and x<60:
                m=W.links[abs(r['links'][z][1])]; u=xy(m[4])[::1 if r['links'][z][1]>0 else -1]; v=xy(W.links[abs(r['links'][z+1][1])][4])[::1 if r['links'][z+1][1]>0 else -1]
                x+=0 if z==q else LineString(u).length; g=LineString(u); e=LineString(v); p=g.interpolate(max(0,g.length-12)); f=e.interpolate(min(12,e.length))
                tn=math.remainder(math.atan2(f.y-u[-1][1],f.x-u[-1][0])-math.atan2(u[-1][1]-p.y,u[-1][0]-p.x),2*math.pi)
                nd=l[2] if False else (m[2] if r['links'][z][1]>0 else m[1])
                if len(W.deg[nd])>2 and abs(tn)>.85: k=n-1 if tn<0 and x<60 else 0; break
                z+=1
        o=laneoff(t,d,k); g=LineString(a); m=max(1,int(round(g.length)))
        for j in range(m): p=g.interpolate(j/m*g.length); pts.append((p.x,p.y)); off.append(o); wid.append(width(t)); lim.append(num(t.get('maxspeed')) or 0)
        node.append((len(pts),m))
    pts.append(tuple(a[-1])); off.append(o); wid.append(width(t)); lim.append(lim[-1])
    pts=np.array(pts); off=np.array(off,float); wid=np.array(wid)
    # run from a bus length before the first stop to a little after the last, straight on if the source line is shorter
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(pts,axis=0).T))]        # chainage of the source line, kept through the overrides so that stops still find their place
    for ov in OVER.get(r['route']+'-'+r['dir'],[]):
        q,_=resample(np.array(ov,float)); q=smooth(q,np.ones(len(q)),20.,40.); a=int(np.argmin(np.hypot(*(pts-q[0]).T))); b=a+int(np.argmin(np.hypot(*(pts[a:a+160]-q[-1]).T)))
        if a<90: a=0                                             # replaces the very start
        pts=np.r_[pts[:a],q,pts[b:]]; off=np.r_[off[:a],np.zeros(len(q)),off[b:]]; wid=np.r_[wid[:a],np.full(len(q),6.),wid[b:]]; lim=lim[:a]+[lim[a]]*len(q)+lim[b:]; d=np.r_[d[:a],np.linspace(d[a],d[b],len(q)),d[b:]]
    A=r['stops'][0][4]/10; B=r['stops'][-1][4]/10; z=lambda a,k:(np.concatenate([np.repeat(a[:1],k),a]) if k>0 else a)
    j=int(np.searchsorted(d,B+30)); pts,off,wid,lim=pts[:j+1],off[:j+1],wid[:j+1],lim[:j+1]; d=d[:j+1]
    e=int(max(0,B+14-d[-1]));  u=pts[-1]-pts[-4]; u/=np.hypot(*u)
    if e: pts=np.r_[pts,pts[-1]+u*np.arange(1,e+1)[:,None]]; off=np.r_[off,np.repeat(off[-1],e)]; wid=np.r_[wid,np.repeat(wid[-1],e)]; lim=lim+[lim[-1]]*e; d=np.r_[d,d[-1]+np.arange(1,e+1)]
    j=max(0,int(np.searchsorted(d,A-35))); pts,off,wid,lim=pts[j:],off[j:],wid[j:],lim[j:]; d=d[j:]; b=int(max(0,20-A)); u=pts[0]-pts[3]; u/=np.hypot(*u)
    if b: pts=np.r_[pts[0]+u*np.arange(b,0,-1)[:,None],pts]; off=np.r_[np.repeat(off[0],b),off]; wid=np.r_[np.repeat(wid[0],b),wid]; lim=[lim[0]]*b+lim; d=np.r_[d[0]-np.arange(b,0,-1),d]
    return pts,off,wid,lim,d
def bake(W,F,r,log=True,stopfix=True):
    C,off,wid,lim,d=base(W,r); n=len(C); d=np.maximum.accumulate(d)
    # headings of a lightly smoothed centreline; trust falls where the centreline has a corner
    CS=smooth(C,np.ones(n),30.,30.); h=head(CS,2); hr=head(C,3); turn=np.abs(np.angle(np.exp(1j*(hr-np.roll(hr,6)))));turn[:6]=0
    corner=gaussian_filter1d((np.roll(turn,-3)>.35).astype(float),4)*4; w=1/(1+TRUST*np.clip(corner,0,1))
    o=W.sv.steer(C,h,gaussian_filter1d(off,6))
    if (ov:=OVER.get(r['route']+'-'+r['dir'])): o=np.where(np.min([shapely.distance(LineString(q),shapely.points(C)) for q in ov],axis=0)<.6,0,o)
    free=np.ones(n) if not ov else 1.-np.isin(np.arange(n),np.where(np.min([shapely.distance(LineString(q),shapely.points(C)) for q in ov],axis=0)<.05)[0])
    # ease in to the kerb at stops
    st=[]; cur=0
    for (_,_,x,y,s) in r['stops']:
        i=int(np.argmin(np.abs(d-s/10)))
        if F and stopfix and not any(LineString(q).distance(Point(C[i]))<.6 for q in OVER.get(r['route']+'-'+r['dir'],[])):                                        # a clear length of kerb: not across a side-road mouth, not back past the last stop
            nx,ny=-np.sin(h),np.cos(h); c=[]; k0=max(0,i-48); k1=min(n,i+40); tt=np.arange(1.5,12,.2); v,_,_=F((C[k0:k1,0,None]+nx[k0:k1,None]*tt).ravel(),(C[k0:k1,1,None]+ny[k0:k1,None]*tt).ravel())
            v=v.reshape(-1,len(tt))<0; KD=np.where(v.any(1),tt[v.argmax(1)]-.1,12.)                 # metres from the line to the kerb that is really there, not to half the mapped width
            for j in range(max(i-34,(st[-1]+20 if st else 12)),min(i+35,n-4)):
                q=KD[max(0,j-12-k0):j+4-k0]; c.append((1.8*abs(j-i)+45*max(0,np.ptp(q)-.35)+(300 if q.max()>9 else 0),j))
            if (r['route']+'-'+r['dir'],len(st)) in STOPAT: z=STOPAT[r['route']+'-'+r['dir'],len(st)]; i=int(np.argmin(np.hypot(C[:,0]-z[0],C[:,1]-z[1]))); c=[(0,i)]
            if c: b0=min(c); (print(f'      stop {len(st)} moved {b0[1]-i:+d} m, cost {b0[0]:.0f}') if log and abs(b0[1]-i)>8 else None); i=b0[1]; kd=float((np.min if (r['route']+'-'+r['dir'],len(st)) in STOPAT else np.median)(KD[max(0,i-12-k0):i+4-k0]))
            else: kd=wid[i]/2
        else: kd=wid[i]/2
        st.append(i)
        if F and stopfix and (r['route']+'-'+r['dir'],len(st)-1) in STOPAT:      # a kerb that runs at an angle to the road, broken by side roads: a straight line along what there is of it
            j=np.arange(max(k0,i-12),i+4); y=KD[j-k0]; m=y<y.min()+1.1; a,b=np.polyfit((j-i)[m],y[m],1) if m.sum()>3 else (0,y.min()); a=float(np.clip(a,-.12,.12)); kd=float(np.min(y[m]-a*(j-i)[m]))+a*np.clip(d-d[i],-16,6)
        e=kd-WID/2-.19                                     # offset that leaves 0.19 m, about 0.25 after smoothing to the kerb
        z=d-d[i]; q=np.clip(np.where(z<-13,(z+37)/24,np.where(z>3,1-(z-3)/20,1)),0,1); q=q*q*(3-2*q)*free; o=o*(1-q)+e*q; w=np.where((z>-13)&(z<4),w*3,w)
    T0=C+np.c_[-np.sin(h),np.cos(h)]*o[:,None]; sh=np.zeros_like(T0); P=smooth(T0,w,60.,400.)
    g=np.ones(n); hist=[]; tight=0; cap=np.full(n,14.)
    for x,y,rr in HOLD: cap[np.hypot(C[:,0]-x,C[:,1]-y)<rr]=4.
    ov=OVER.get(r['route']+'-'+r['dir'])
    if ov: z=np.min([shapely.distance(LineString(o),shapely.points(C)) for o in ov],axis=0)<.6; w=np.where(z,2.,w); cap[z]=0.
    # room asked for beside the body: a hand's breadth in general, a good deal more beside a refuge and along the measured streets, not at a stop
    mg=np.full(n,.18); far=np.min([np.abs(d-d[i]) for i in st],axis=0) if st else np.full(n,99.); zs=np.clip((far-24)/14,0,1)
    for q in W.sv.isl: mg=np.where(np.hypot(C[:,0]-q['x'],C[:,1]-q['y'])<q['len']/2+16,.8,mg)
    mg=np.where((shapely.distance(W.sv.ML,shapely.points(C))<4)|(np.min([np.hypot(C[:,0]-x,C[:,1]-y)-q for x,y,q,*z in ROOM if not z or r['route']+'-'+r['dir'] in z[0]],axis=0)<0),np.maximum(mg,.18+.45*zs),mg); mg=gaussian_filter1d(mg,3)[:,None]
    for it in range(260):
        ds=np.hypot(*np.diff(P,axis=0).T); H=sweep(P); X,Y,side=body(P,H); v,gx,gy=F(X.ravel(),Y.ravel()); v=v.reshape(X.shape); m=np.clip(mg-v,0,3)
        bad=(m>.2).sum(); hist.append(int(bad))
        gx=gx.reshape(X.shape); gy=gy.reshape(X.shape); k=np.argmax(m,axis=1); ii=np.arange(n)
        pu=np.zeros_like(T0)
        for sd in(1,-1):
            q=np.where(side==sd,m,0); k=np.argmax(q,axis=1); pu+=np.c_[gx[ii,k],gy[ii,k]]*q[ii,k][:,None]
        pu=np.c_[gaussian_filter1d(pu[:,0],1.5),gaussian_filter1d(pu[:,1],1.5)]
        sh=sh*.995+pu*(.9/np.maximum(w,.12))[:,None]*.5; mag=np.hypot(*sh.T); sh*=np.minimum(1,cap/np.maximum(mag,1e-6))[:,None]
        P=smooth(T0+sh,w,60.,400.,g)
        ds=np.hypot(*np.diff(P,axis=0).T); hh=np.unwrap(np.arctan2(*np.diff(P,axis=0).T[::-1])); kk=np.r_[0,np.abs(np.diff(hh))/np.maximum((ds[1:]+ds[:-1])/2,.05),0]
        ti=kk>1/RMIN; tight=int(ti.sum()); 
        if tight and it<220: g=np.minimum(g*(1+.12*np.clip(gaussian_filter1d(ti.astype(float),3)*3,0,1)),400)
        if it>30 and max(hist[-8:])==0 and not tight: break
    Q,_=resample(P); Q=smooth(Q,np.ones(len(Q)),1.,2.); Q,_=resample(Q)
    return Q,C,d,st,lim,hist
def check(W,Q,F=None):
    """exact swept-path test on polygons: list of (s, metres outside) for runs of samples outside"""
    H=sweep(Q); s=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]; out=[]; raw=[]
    X,Y,_=body(Q,H); v,_,_=F(X.ravel(),Y.ravel()); v=v.reshape(X.shape).min(1); return s,v,H
def kinks(Q):
    h=np.unwrap(head(Q)); k=np.abs(np.gradient(h)); return 1/max(k.max(),1e-6),int((k>1/8).sum()),np.abs(np.diff(h,2)).max()
def runs(s,m):
    o=[];a=None
    for i,x in enumerate(m):
        if x and a is None:a=i
        if a is not None and (not x or i==len(m)-1): o.append((a,i)); a=None
    return o
def cache(F,put=False):
    import pickle; p=os.environ.get('NETCACHE')
    if not p: return
    if put: pickle.dump((F.ix,F.a),open(p,'wb'))
    elif os.path.exists(p): F.ix,F.a=pickle.load(open(p,'rb'))
def swept(line,grow=0.):
    Q,_=resample(xy(line)); H=sweep(Q); X,Y,_=body(Q,H,grow); k=[0,6,13,7]
    return shapely.polygons(np.stack([X[:,k],Y[:,k]],2)),Q,H
STOPAT={('R68-out',25):(196.2,160.9),('R68-out',22):(-148.6,989.4)}                       # where the front of the bus stands, when the nearest straight kerb is not the real place
ROOM=[(3707,4352,26),(1669,3268,16,('33-in','R68-out','371-in','65-in'))]                               # corners with space to spare, where the bus should not hug the kerb: x, y, radius
EASE=('R68-in','R68-out','33-in','33-out')
def patches(W,D):
    """slivers of extra carriageway where the tagged widths are too tight for a bus"""
    out=[]; rep=collections.Counter(); own=shapely.MultiLineString([xy(D[k]['line']) for k in EASE])
    for id,r in D.items():
        S,Q,H=swept(r['line'],.06); T,_,_=swept(r['line'],.7)
        # where the bus turns hard the kerb is eased back a little further, or the least error of the driver puts a wheel on it; not beside a stop
        k=np.abs(np.gradient(np.unwrap(gaussian_filter1d(head(Q),2)))); u=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]; near=np.min([np.abs(u-q/10) for q in r['stops']],axis=0)
        hard=np.interp(np.arange(len(Q)),np.arange(len(Q)),np.maximum.reduce([np.roll(k,j) for j in range(-6,14)]))>1/26
        if id in EASE: S=np.where(hard&(near>20),T,S)
        for i in range(0,len(S),40):
            u=shapely.union_all(S[i:i+44]); b=u.bounds; R=road(W,b)
            if id not in EASE:                               # the ground keeps islands that the path takes for road: cut them back where the bus passes. The R68 and 33 have been looked over by hand
                c=W.surface((b[0]-12,b[1]-12,b[2]+12,b[3]+12)); c=[Polygon(h) for q in getattr(c,'geoms',[c]) if q.geom_type=='Polygon' for h in q.interiors]
                R=R.difference(shapely.union_all([h for h in c if 5<h.area<3000 and h.distance(own)>14 and not W.ringt.query(h,'intersects').size]))
            z=u.difference(R).difference(W.sv.U.buffer(.05)).buffer(-.04).buffer(.16)
            if z.area>.3: rep[id]+=round(z.area,1); out.append(z)
    u=shapely.union_all(out).simplify(.05) if out else Polygon(); g=[q for q in getattr(u,'geoms',[u]) if not q.is_empty]
    n=save('game/data/net/patch.json.gz',[[dm(c) for q in p.exterior.coords[:-1] for c in q] for p in g]); print('patches',len(g),'area',round(u.area),'m2',n,'bytes',dict(rep))
def main(ids=None):
    W=World(); junctions(W); past(W); F=Sdf(W); cache(F); out={}; p=os.path.join(ROOT,'game/data/drives.json.gz')
    if ids==['patch']: patches(W,load('game/data/drives.json.gz')); return
    if os.path.exists(p): out=load('game/data/drives.json.gz')
    for id in ids or W.routes:
        r=W.routes[id]; t=time.time(); Q,C,d,st,lim,hist=bake(W,F,r); s,v,H=check(W,Q,F)
        # stops: project the kerb-side stop position on to the path, in order, near where the source line has it
        L=LineString(Q); ss=[]; last=0; pi=0
        for (nm,_,x,y,q),i in zip(r['stops'],st):
            z0=last+d[i]-d[pi]; pi=i; g=np.arange(max(last+1 if ss else 0,z0-60),min(L.length,z0+60),.25); q=shapely.line_interpolate_point(L,g); u=float(g[np.argmin(shapely.distance(q,Point(C[i]))+abs(g-z0)*.001)]); ss.append(u); last=u
        # limits, short blips merged
        a=[]; 
        for i,z in enumerate(lim): z=z or (a[-1][1] if a and a[-1][1]<=30 else 20); (a.append([i,z]) if not a or a[-1][1]!=z else None)
        i=1
        while i<len(a):
            e=a[i+1][0] if i+1<len(a) else len(lim)
            if e-a[i][0]<60: a.pop(i)
            elif a[i][1]==a[i-1][1]: a.pop(i)
            else: i+=1
        limit=[[dm(L.project(Point(C[min(i,len(C)-1)]))) if i else 0,int(z)] for i,z in a]; limit=[x for j,x in enumerate(limit) if j==0 or x[0]>limit[j-1][0]]
        out[id]=dict(line=[dm(c) for q in LineString(Q).simplify(.03).coords for c in q],stops=[dm(x) for x in ss],limit=limit)
        R=[x for x in runs(s,v<-.05)]
        print(f'{id:8s} {L.length/1000:6.2f} km  {len(out[id]["line"])//2} pts  outside {sum(1 for x in v if x<-.05)} m in {len(R)} places, worst {v.min():.2f}  min radius {kinks(Q)[0]:.1f}, tight {kinks(Q)[1]} m  it {len(hist)}  {time.time()-t:.0f}s',flush=True)
        for a,b in sorted(R,key=lambda x:v[x[0]:x[1]+1].min())[:12]: print(f'      s={s[a]:.0f}-{s[b]:.0f}  {v[a:b+1].min():.2f} m at {Q[a][0]:.0f},{Q[a][1]:.0f}')
        save('game/data/drives.json.gz',out)
    cache(F,True); patches(W,out); print('drives.json.gz',os.path.getsize(p)//1000,'kB'); return W,F
if __name__=='__main__': main(sys.argv[1:] or None)

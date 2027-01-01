"""Road paint and ironwork for tools/ground_bake.py. Every item belongs to the cell its centre lies in.
Vertex: x, y (world m), mode, u, v, up (cm above height()), rnd.  Drawn in list order: patches, seams, paint, ironwork."""
import math,collections,json,gzip,os
import numpy as np, shapely
from shapely.geometry import Polygon,LineString,Point,box
from shapely.strtree import STRtree
import ground_places as GP
from net_minis import MINIS,yes as mini_at
WHITE,YELLOW,PATCH,TAR,COVER,ROUND,GULLY,TACT,TACTR,BUFF,STUD,MAROON,RED,RAINBOW,FRESH,GREEN,COURSE=range(17)
_G={}
def glyphs(txt,h,w):
    """text as triangles, letter height h (along the reading direction), total width w, centred"""
    k=(txt,h,w)
    if k not in _G:
        from matplotlib.textpath import TextPath; from matplotlib.font_manager import FontProperties
        T=TextPath((0,0),txt,size=100,prop=FontProperties(family='DejaVu Sans',weight='bold',stretch='condensed')); T.interpolation_steps if 0 else None
        ps=[p for p in T.to_polygons(closed_only=True) if len(p)>3]; g=Polygon()
        for p in sorted((Polygon(p).buffer(0) for p in ps),key=lambda p:-p.area): g=g.difference(p) if g.contains(p.representative_point()) else g.union(p)
        a,b,c,d=g.bounds; g=shapely.transform(g,lambda q:(q-[(a+c)/2,(b+d)/2])*[w/(c-a),h/(d-b)]).simplify(.025*min(1,h)); 
        _G[k]=[np.array(t.exterior.coords)[:3] for t in shapely.get_parts(shapely.constrained_delaunay_triangles(g))]
    return _G[k]
class Out:
    def __init__(o,x0,y0,upf): o.b=(x0,y0,x0+250,y0+250); o.L=[[],[],[],[]]; o.up=upf
    def own(o,x,y): return o.b[0]<=x<o.b[2] and o.b[1]<=y<o.b[3]
    def poly(o,lay,pts,mode,rnd=128,uv=None,foot=False):
        """convex polygon as a fan"""
        c=np.mean(pts,0)
        if not foot and getattr(o,'isl',None) is not None and not o.isl.is_empty and o.isl.intersects(Polygon(pts)): return      # nothing of the road is painted on these islands
        if not o.own(*c) or mode in(PATCH,TAR,COVER,ROUND) and getattr(o,'words',None) and o.words.intersects(Polygon(pts)): return
        P=np.asarray(pts,float); a=0
        for i in range(len(P)): a+=P[i-1][0]*P[i][1]-P[i][0]*P[i-1][1]
        ix=list(range(len(P))); ix=ix if a>0 else ix[::-1]; up=[o.up(*p) if foot else 0 for p in P]
        v=[(P[i][0],P[i][1],mode,*(uv[i] if uv is not None else (0,0)),up[i],rnd) for i in ix]
        o.L[lay].append((v,[(0,i,i+1) for i in range(1,len(P)-1)]))
    def rect(o,lay,x,y,h,l,w,mode,rnd=128,uv=True,foot=False,seg=6.):
        """centred, l along h; long ones are cut so that they follow the road"""
        c,s=math.cos(h),math.sin(h); n=max(1,math.ceil(l/seg-1e-6))
        for k in range(n):
            a,b=-l/2+l*k/n,-l/2+l*(k+1)/n; q=[(a,-w/2),(b,-w/2),(b,w/2),(a,w/2)]
            o.poly(lay,[(x+c*u-s*v,y+s*u+c*v) for u,v in q],mode,rnd,[(0,0),(255,0),(255,255),(0,255)] if uv else None,foot)
    def seg(o,lay,a,b,w,mode,rnd=128):
        d=math.hypot(b[0]-a[0],b[1]-a[1])
        if d>.05: o.rect(lay,(a[0]+b[0])/2,(a[1]+b[1])/2,math.atan2(b[1]-a[1],b[0]-a[0]),d,w,mode,rnd,False)
    def text(o,x,y,h,txt,ht,wd,mode,rnd=128):
        """h is the way the reader looks; the letters are ht tall along it"""
        if not o.own(x,y): return
        c,s=math.cos(h),math.sin(h)
        for t in glyphs(txt,ht,wd): o.tri(2,[(x+c*q[1]+s*q[0],y+s*q[1]-c*q[0]) for q in t],mode,rnd)
    def tri(o,lay,P,mode,rnd):
        a=(P[1][0]-P[0][0])*(P[2][1]-P[0][1])-(P[1][1]-P[0][1])*(P[2][0]-P[0][0]); P=P if a>0 else P[::-1]; o.L[lay].append(([(p[0],p[1],mode,0,0,0,rnd) for p in P],[(0,1,2)]))
    def done(o):
        V={};vs=[];ix=[]
        for lay in o.L:
            for v,t in lay:
                m=[]
                for x,y,md,u,w,up,r in v:
                    k=(int(round((x-o.b[0]-125)*256)),int(round((y-o.b[1]-125)*256)),int(md),int(u),int(w),int(min(31,max(0,up)))|(int(r)>>5)<<5,0,0)
                    if k not in V: V[k]=len(vs); vs.append(k)
                    m.append(V[k])
                for q in t: ix+=[m[a] for a in q]
        return np.array(vs,int).reshape(-1,8),np.array(ix,int)
import net_manor_data as MANOR
def even(D,reach=17.,sg=7.):
    """the dashes of centre lines, moved sideways onto one even line: where the middle shifts, a painter's line swings over gently and no dash stands askew. In: [(a,b)], out the same in the same order"""
    n=len(D)
    if n<2: return D
    E=np.array([p for d in D for p in d],float); H=E[1::2]-E[::2]; ln=np.hypot(*H.T); H=H/np.maximum(ln,1e-6)[:,None]; own=np.arange(2*n)//2
    def on(e):                                                 # the dash that carries on from this end: near, ahead, hardly to the side, much the same way
        i=e//2; u=H[i]*(1 if e%2 else -1); v=E-E[e]; al=v@u; la=np.abs(v@[-u[1],u[0]]); w=np.where(np.arange(2*n)%2==0,1,-1)*(H[own]@u)
        ok=(al>-.5)&(al<8.)&(la<1.7)&(w>.8)&(own!=i); return int(np.argmin(np.where(ok,al+2*la,1e9))) if ok.any() else -1
    nx=[on(e) for e in range(2*n)]; nx=[k if k>=0 and nx[k]==e else -1 for e,k in enumerate(nx)]; out=[]
    for i in range(n):
        m=(E[2*i]+E[2*i+1])/2; t=H[i]; X=[]; Y=[]; W=[]
        def add(j,far):
            for e in(2*j,2*j+1): v=E[e]-m; X.append(v@t); Y.append(t[0]*v[1]-t[1]*v[0]); W.append(math.exp(-(far/sg)**2/2)*max(.3,min(1,ln[j]/4)))
        add(i,0); ends=[0,0]
        for sd in(1,0):
            e=2*i+sd; far=0.
            for _ in range(12):
                k=nx[e]
                if k<0 or k//2==i: break
                j=k//2; far=math.dist((E[2*j]+E[2*j+1])/2,m)
                if far>reach: break
                add(j,far); ends[sd]=1; e=k^1
        if sum(ends)==0: out.append(D[i]); continue
        X,Y,W=np.array(X),np.array(Y),np.sqrt(W); dg=2 if sum(ends)==2 and len(X)>=8 else 1
        c=np.polyfit(X,Y,dg,w=W); q=[]
        for x in(-ln[i]/2,ln[i]/2): y=float(np.polyval(c,x)); q.append((float(m[0]+t[0]*x-t[1]*y),float(m[1]+t[1]*x+t[0]*y)))
        out.append(tuple(q))
    return out
def paint(s,cx,cy,S,near,dr,hsh,MAINHW,width,oneway,split,laneoff,minis=()):
    x0,y0=cx*250,cy*250
    D=np.array(dr).reshape(-1,3)
    def up(x,y):
        if not len(D): return 12
        e=np.clip((np.hypot(D[:,0]-x,D[:,1]-y)-D[:,2])/.9,0,1).min(); return round(2+10*e)
    o=Out(x0,y0,up); BB=box(x0-32,y0-32,x0+282,y0+282); shapely.prepare(S); inS=lambda x,y:shapely.contains_xy(S,x,y)
    net=s.netix; cross=[c for c in net['crossings'] if x0-45<c[0]<x0+295 and y0-45<c[1]<y0+295]; poles=[p for p in net['poles'] if x0-45<p[3]<x0+295 and y0-45<p[4]<y0+295]
    stop=[l for q in net['signals'] for l in q[9] if x0-60<l[0]<x0+310 and y0-60<l[1]<y0+310]
    slots=np.array([q for q in s.slots if x0-10<q[0]<x0+260 and y0-10<q[1]<y0+260]).reshape(-1,2)
    # zones where the ordinary lines stop: crossings with their zig-zags, bus cages
    zz=[]; czone=[]; ONE=[]
    def one(x,y,h):                                           # 1 or -1: a one-way street, with or against the crossing's heading; 0 two ways
        b=min(((s.links[i][2].distance(Point(x,y)),i) for i in near if s.hw[i] not in('service','track','pedestrian')),default=(9,0))
        if b[0]>6 or not oneway(s.links[b[1]][1]): return 0
        g=s.links[b[1]][2]; u=g.project(Point(x,y)); a,e=g.interpolate(max(0,u-2)),g.interpolate(min(g.length,u+2)); return int(math.copysign(1,((e.x-a.x)*math.cos(h)+(e.y-a.y)*math.sin(h))*oneway(s.links[b[1]][1])))
    for c in cross:
        x,y,h,w,ln,sig,si=c[:7]; free=not(sig and si>=0 and net['signals'][si][3] not in('ped','crossing','pelican','puffin')); L=(17.5 if free else 2.5)+w/2; d1=one(x,y,h) if free and sig and ln<9.5 and c[1]>0 and any(math.dist((x,y),q)<3 for q in GP.ONEWAYZIG) else 0; ONE.append(d1); La,Lb=(L,L) if not d1 else (25.5,8.)[::d1]
        q=LineString([(x-math.cos(h)*La,y-math.sin(h)*La),(x+math.cos(h)*Lb,y+math.sin(h)*Lb)]).buffer(ln/2+.6,cap_style='flat'); czone.append(q); zz.append(free)
    cage=[]
    for p in poles:
        x,y,h,cg=p[3],p[4],p[5],p[13]
        if cg: cage.append(LineString([(x-math.cos(h)*cg*.72,y-math.sin(h)*cg*.72),(x+math.cos(h)*cg*.28,y+math.sin(h)*cg*.28)]).buffer(3.1,cap_style='flat'))
    CZ=shapely.union_all(czone) if czone else Polygon(); CG=shapely.union_all(cage) if cage else Polygon(); shapely.prepare(CZ); shapely.prepare(CG)
    RM=[m for m in MINIS if x0-30<m['c'][0]<x0+280 and y0-30<m['c'][1]<y0+280]; RZ=shapely.union_all([Point(m['c']).buffer(m['zone']) for m in RM]+[Polygon(q) for m in RM for q in m.get('clear',())]) if RM else Polygon(); shapely.prepare(RZ)      # laid by hand below
    mi=s.mt.query(BB); M=[s.mouths[i] for i in mi]; byl=collections.defaultdict(list)
    for m in M: byl[m['link'],m['end']].append(m)
    sl=np.array([[l[0],l[1]] for l in stop]).reshape(-1,2)
    signalled=lambda x,y,r=9:len(sl)>0 and np.hypot(sl[:,0]-x,sl[:,1]-y).min()<r
    NL=shapely.union_all([p for e,p in GP.along(GP.NOLANES,5)]); shapely.prepare(NL)
    DB=shapely.union_all([p for e,p in GP.along(GP.DOUBLE)]); shapely.prepare(DB);
    import net_width as NW; WD=s.w.wd; HZ=[]; side=[]           # hatched middles, bays and cycle lanes of the measured streets
    for r in WD.R:
        for v in(r.hat,*r.use):
            k=0
            while k<r.n:
                if not v[k] or v[k]=='p' or v[k]=='s': k+=1; continue
                j=k
                while j+1<r.n and v[j+1]==v[k] and (v is not r.hat or (abs(r.pm[j+1]-r.pm[k])<1 or abs(r.pm[j+1]-r.pm[j])<.2)): j+=1
                if j-k>3 and shapely.box(x0-20,y0-20,x0+270,y0+270).intersects(LineString(r.P[k:j+1])):
                    if v is r.hat: HZ.append(LineString([r.P[i]+r.N[i]*r.pm[i] for i in range(k,j+1)]).buffer(v[k]/2+.4,cap_style='flat')); side.append(('h',r,k,j,0))
                    else: side.append((v[k],r,k,j,0 if v is r.use[0] or np.shares_memory(v,r.use[0]) else 1))
                k=j+1
    GP.along([]); HL={}
    for e in GP.HATCH:
        l=shapely.ops.substring(LineString((np.array(GP._D[e[0]]['line'],float).reshape(-1,2)/10).tolist()),e[1],e[2]); HL[e[0],e[1]]=l; HZ.append(l.offset_curve(e[3]).buffer(e[4]/2+.4,cap_style='flat'))
    M20=[LineString((np.array(GP._D[e[0]]['line'],float).reshape(-1,2)/10).tolist()).interpolate(e[1]).coords[0] for e in GP.MARKS if e[3]=='20']      # roundels seen in photographs: none by chance near them
    WZ=shapely.union_all([Polygon([(x+math.cos(h)*u-math.sin(h)*v,y+math.sin(h)*u+math.cos(h)*v) for u,v in((-e[4]/2-.3,-e[5]/2-.6),(e[4]/2+.3,-e[5]/2-.6),(e[4]/2+.3,e[5]/2+.6),(-e[4]/2-.3,e[5]/2+.6))]) for e in GP.MARKS if len(e)>4 for x,y,h in[pth(LineString((np.array(GP._D[e[0]]['line'],float).reshape(-1,2)/10).tolist()),e[1],e[2])]]); shapely.prepare(WZ); WZ=shapely.union_all([WZ,*[Polygon(q[0]) for q in GP.BOXPOLY]]); shapely.prepare(WZ); o.words=WZ; o.isl=shapely.union_all([Polygon(q).buffer(.05) for q in(GP._X,*GP._S,*GP.NOPAINT)]); shapely.prepare(o.isl)      # lane lines stop for words, no cover or patch lies over them
    MZ=shapely.union_all([p for _,p in GP.along(GP.MIDL())]); MID=[]; shapely.prepare(MZ)      # the solid line there makes way for a painted strip
    RT=shapely.union_all([p for e,p in GP.along(GP.REDROUTE)]); shapely.prepare(RT)
    NOD=shapely.union_all([z for z in(CZ,RZ,*HZ,*[Polygon(q) for q in GP.NODASH]) if not z.is_empty]); shapely.prepare(NOD)
    # ---- lines along each road
    CL=[]; OL=shapely.union_all([p for _,p in GP.along(GP.ONELANE,5)]); shapely.prepare(OL)
    def finish(a,b,of,on,wd,ow,r):
        l_=LineString([a,b])
        if on==4 and shapely.intersects(NOD,l_):       # a long dash stops at a crossing, a ring and a hatched area
            l_=max(getattr(l_.difference(NOD),'geoms',[l_.difference(NOD)]),key=lambda z:z.length)
            if l_.length<1: return
            a,b=l_.coords[0],l_.coords[-1]
        c=((a[0]+b[0])/2,(a[1]+b[1])/2)
        if ow and shapely.contains_xy(NL,*c): return
        if of==0 and shapely.contains_xy(MZ,*c): MID.append(LineString([a,b])); return
        if o.own(*c) and not shapely.intersects(WZ,LineString([a,b])) and not shapely.contains_xy(CZ,*c) and not shapely.contains_xy(RZ,*c) and inS(*c):
            if shapely.contains_xy(DB,*c):
                q=.1/max(.01,math.dist(a,b)); w_=((a[1]-b[1])*q,(b[0]-a[0])*q); a,b=(1.15*a[0]-.15*b[0],1.15*a[1]-.15*b[1]),(1.15*b[0]-.15*a[0],1.15*b[1]-.15*a[1])
                for v in(1,-1): o.seg(2,(a[0]+v*w_[0],a[1]+v*w_[1]),(b[0]+v*w_[0],b[1]+v*w_[1]),.1,WHITE,r)
            else: o.seg(2,a,b,wd,WHITE,r)
    for i in near:
        id_,t,g,na,nb=s.links[i]; hw=s.hw[i]; w=width(t); L=g.length; ow=oneway(t)
        if hw in('service','track','pedestrian') or L<4: continue
        main=hw in MAINHW; a0=a1=0.
        def trim(nd,e):                                        # keep out of the middle of a junction
            if byl.get((i,e)): return min(q for q in [g.project(Point(m['x'],m['y'])) if e==0 else L-g.project(Point(m['x'],m['y'])) for m in byl[i,e]])+1.2
            ls=s.node[nd]; q=[width(s.links[k][1]) for k,_ in ls if k!=i and s.hw[k] in MAINHW]
            return max(q)/2+.5 if len(q)>1 else 0
        a0,a1=trim(na,0),L-trim(nb,1)
        if a1-a0<2: continue
        n,lw,back=split(t,1)
        if not ow and shapely.contains_xy(OL,*g.interpolate(.5,normalized=True).coords[0]): n=back=1      # the bus lane the map still has is gone: one broken line in the middle
        lines=[]                                                 # (offset, mark, gap, width, from, to)
        if not ow and w>=5.5:
            if main:
                sg0=signalled(*g.interpolate(a0).coords[0]); sg1=signalled(*g.interpolate(a1).coords[0]); bend=False
                lines.append((0,4,2,.1,a0,a1))              # the warning line, 4 m and 2 m: every photo along the 33 and R68 shows it on the main roads
                if n>1 or back>1:
                    lines[-1]=(0,L,0,.1,a0,a1)
                    for k in range(1,n): lines.append((w/2-lw*k,1,5,.1,a0,a1))
                    for k in range(1,back): lines.append((-w/2+lw*k,1,5,.1,a0,a1))
            else:
                for e in(0,1):
                    if byl.get((i,e)): f,u=((a0,a0+11) if e==0 else (a1-11,a1)); lines.append((0,2,4,.1,max(a0,f),min(a1,u)))
        elif ow and (n if ow>0 else back)>1:
            k0=n if ow>0 else back
            for k in range(1,k0): lines.append((w/2-lw*k,1,5,.1,a0,a1))
        for of,on,gap,wd,f,u in lines:
            per=on+gap; k=0; r=int(hsh(id_)*255)
            while f+k*per<u-.3:
                p=f+k*per; q=min(u,p+on); k+=1; m=max(1,math.ceil((q-p)/6))
                for j in range(m):
                    a=pt(g,p+(q-p)*j/m,of); b=pt(g,p+(q-p)*(j+1)/m,of)
                    if hw in MAINHW:
                        t_=math.atan2(b[1]-a[1],b[0]-a[0]); z=s.w.sv.mid([a,b],t_); a,b=[(P[0]-math.sin(t_)*v,P[1]+math.cos(t_)*v) for P,v in((a,z[0]),(b,z[1]))]
                        if of==0 and WD.near.contains(Point(a)):
                            y=NW.middle(s.w,[a,b]); a,b=(a[0]+y[0][0],a[1]+y[0][1]),(b[0]+y[1][0],b[1]+y[1][1])
                            if HZ and any(z_.contains(Point((a[0]+b[0])/2,(a[1]+b[1])/2)) for z_ in HZ): continue
                    if on in(1,4) and hw in MAINHW: CL.append((a,b,of,on,wd,ow,r))               # drawn below, once the whole line is known
                    else: finish(a,b,of,on,wd,ow,r)
        # roundels, arrows, patches, covers
        lim=str(t.get('maxspeed','20 mph'))
        if main and lim.startswith('20') and L>45 and hsh(id_,9)<.22 and not any(math.hypot(g.centroid.x-x,g.centroid.y-y)<110 for x,y in M20):
            for d in((1,-1) if not ow else (ow,)):
                u=L*(.5+.12*d); of=laneoff(t,d,0)*d; x,y,h=pth(g,u,of); h=h if d>0 else h+math.pi
                if o.own(x,y) and not shapely.contains_xy(CZ,x,y) and CG.distance(Point(x,y))>3: roundel(o,x,y,h)
        rn=lambda k:hsh(id_,k,31)
        u=4+rn(1)*40; k=10
        while u<L-3:
            k+=7; x,y,h=pth(g,u,(rn(k)-.5)*(w-1.6)); r=int(rn(k+1)*255)
            if o.own(x,y) and inS(x,y):
                if rn(k+2)<.62: o.rect(1,x,y,h,.98,.8,TAR,r,False); o.rect(3,x,y,h,.72,.62,COVER,r)
                else: o.rect(3,x,y,h+.3,.66,.66,ROUND,r)
            u+=16+rn(k+3)*(38 if main else 55)
        u=6+rn(2)*60; k=1000; laid=not main and t.get('surface') in('sett','cobblestone','paving_stones')      # no tarmac patches in a street of setts
        while u<L-6 and not laid:
            k+=11; ty=rn(k); r=int(rn(k+1)*255); sd=1 if rn(k+2)<.5 else -1
            if ty<.4: l,b,of=.55+rn(k+3)*.5,w/2-.25,sd*(w/4)                        # trench from the main to a house
            elif ty<.8: l,b,of=2+rn(k+3)*7,.6+rn(k+4)*1.1,sd*(w/2-.9-rn(k+5)*1.3)       # along the services
            else: l,b,of=1.+rn(k+3)*1.6,.9+rn(k+4)*1.2,(rn(k+5)-.5)*(w-2.5)
            x,y,h=pth(g,u,of)
            if o.own(x,y) and inS(x,y):
                o.rect(0,x,y,h,l,b,PATCH,r,False)
                if rn(k+6)<.7:
                    c,q=math.cos(h),math.sin(h)
                    for a,e,ll,ww in((l/2,0,.06,b+.06),(-l/2,0,.06,b+.06),(0,b/2,l,.05),(0,-b/2,l,.05)): o.rect(1,x+c*a-q*e,y+q*a+c*e,h,ll,ww,TAR,r,False)
            u+=(14 if main else 20)+rn(k+7)*60
        if main and rn(3)<.75:                                 # the joint where two widths of surfacing meet
            n_=int(L/5); of=.35 if rn(4)<.5 else -.4
            for j in range(n_): o.seg(1,pt(g,j*5,of+.05*math.sin(j*1.7)),pt(g,j*5+5,of+.05*math.sin(j*1.7+1.7)),.035,TAR,90)
    for k_ in(1,4):
        C_=[q for q in CL if q[3]==k_]
        for (a,b),q in zip(even(even([q[:2] for q in C_])),C_): finish(a,b,*q[2:])
    # ---- marked bays, and the hatching that leads up to a refuge
    sv=s.w.sv; DP=sv.DEPTH; BY=[]
    def path(ps,wd,col,r=190,on=0,gap=0):
        for a,b in zip(ps,ps[1:]):
            c=((a[0]+b[0])/2,(a[1]+b[1])/2)
            if o.own(*c) and inS(*c) and not shapely.contains_xy(CZ,*c): o.seg(2,a,b,wd,col,r)
    for sd,a,b in sv.bays:
        g=sv.band(sd,[(a,sv.kerb(sd,a)),((a+b)/2,sv.kerb(sd,(a+b)/2)),(b,sv.kerb(sd,b))]); ln=lambda u:sv.kerb(sd,u)-DP
        if not g.intersects(BB): continue
        BY.append(g.buffer(1.2)); e=lambda u,v:sv.at(u,sd*v)[:2]
        for u in np.arange(a,b-.4,1.5): path([e(u,ln(u)),e(min(b,u+.9),ln(u))],.09,WHITE)
        for u in(a,b): path([e(u,ln(u)),e(u,ln(u)+DP-.3)],.09,WHITE)
    BY=shapely.union_all(BY) if BY else Polygon(); shapely.prepare(BY)
    for q in sv.islands((x0-20,y0-20,x0+270,y0+270)):
        c_,s_=math.cos(q['h']),math.sin(q['h']); P=lambda u,v:(q['x']+c_*u-s_*v,q['y']+s_*u+c_*v); l,w=q['len']/2,q['wid']/2
        for d in(1,-1):
            if q['s'] is None or shapely.distance(CZ,Point(q['x'],q['y']))<14: continue      # zig-zags run here, or laid by hand
            if any(z_.contains(Point(P(d*(l+3),0))) for z_ in HZ): continue      # the measured hatching runs up to it already
            for sg in(1,-1): path([P(d*(l+.5+k*2),sg*(w*(1-k/5)+.1)) for k in range(6)],.1,WHITE)
            for k in range(1,5): v=w*(1-(k-.3)/5); path([P(d*(l+.4+k*2-.9),-v),P(d*(l+.4+k*2-.2),v)],.15,WHITE)
        for sg in(1,-1): path([P(u,sg*(w+.22)) for u in np.linspace(-l,l,4)],.1,WHITE)
    for r_,a,b,d_ in GP.INSET:
        l=LineString((np.array(GP._D[r_]['line'],float).reshape(-1,2)/10).tolist())
        if not shapely.ops.substring(l,a,b).buffer(6).intersects(BB): continue
        def e(u,v): p,q,c=l.interpolate(u-1),l.interpolate(u+1),l.interpolate(u); h=math.hypot(q.x-p.x,q.y-p.y); return (c.x-(q.y-p.y)/h*v,c.y+(q.x-p.x)/h*v)
        for u in np.arange(a+.6,b-.9,1.5): path([e(u,d_),e(u+.9,d_)],.09,WHITE)
    for e in GP.HATCH:
        l=HL[e[0],e[1]]; n=int(l.length/2)
        if not l.buffer(9).intersects(BB): continue
        def E(u,f):
            w=e[4]/2*min(1,(u+.8)/5,(n-u+.8)/5); a,b=(l.interpolate(max(0,min(l.length,u*2+z))) for z in(-.5,.5)); d=max(.01,a.distance(b)); t=e[3]+f*w; return ((a.x+b.x)/2-(b.y-a.y)/d*t,(a.y+b.y)/2+(b.x-a.x)/d*t)
        for f in(1,-1):
            for u in np.arange(0,n-1,3.): path([E(u,f),E(min(n,u+1.),f),E(min(n,u+2.),f)],.1,WHITE)
        for u in np.arange(1,n-1,1.5): path([E(u,-1),E(min(n,u+e[4]*.375),1)],.15,WHITE)
    for k_,r,i0,i1,q in side:
        sg=1 if q==0 else -1; ks=range(i0,i1+1); W2=lambda i,o:tuple(r.P[i]+r.N[i]*o)
        if k_=='h':                                              # broken edges, and strokes across that lean with the traffic
            hw_=r.hat[i0]/2;
            def E(u,f):
                a=int(min(u,i1-1)); t=u-a; g=min(1,(u-i0+.8)/5+9*(i0>0 and 0<abs(r.hat[i0-1]-r.hat[i0])<.05),(i1-u+.8)/5+9*(i1+1<r.n and 0<abs(r.hat[i1+1]-r.hat[i1])<.05)); p=np.array(W2(a,r.pm[a]+f*hw_*g))*(1-t)+np.array(W2(a+1,r.pm[a]+f*hw_*g))*t; return (p[0],p[1])
            for f in(1,-1):
                for u in np.arange(i0,i1-1,3.): path([E(u,f),E(min(i1,u+1.),f),E(min(i1,u+2.),f)],.1,WHITE)
            if any(a<=(i0+i1)*NW.STEP/2<=b for a,b in getattr(NW.M,'TURN',{}).get(r.name[:3],[])): continue
            for u in np.arange(i0+1,i1-1,1.5): path([E(u,-1),E(min(i1,u+hw_*.75),1)],.15,WHITE)
            continue
        edge=lambda i:sg*(r.g[q][i]+r.d[q][i]-(2.0 if k_=='b' else 3.0 if k_=='r' else r.lw[i] if k_=='l' else 1.45)); ok=lambda i:k_ in 'ck' or not r.mouth[q][max(0,i-2):i+3].any()
        for i in range(i0,i1):
            a,b=np.array(W2(i,edge(i))),np.array(W2(i+1,edge(i+1)))
            if not ok(i): continue
            if k_=='b': path([a,a*.45+b*.55],.09,WHITE)
            elif k_=='l': path([a,b],.25,WHITE)
            elif k_=='r' or not shapely.contains_xy(CG,*a):
                path([a,b],.14,WHITE)
                if k_ in 'kr':
                    f=lambda j,v:np.array(W2(j,edge(j)+sg*v)); wd_=2.6 if k_=='r' else 1.15; o.poly(0,[f(i,.1),f(i+1,.1),f(i+1,.1+wd_),f(i,.1+wd_)],MAROON,128)
        if k_ in 'ck':                                           # cycle symbols, read along the lane
            for i in range(i0+6,i1-3,45):
                if not ok(i): continue
                f=1 if q==0 else -1; C=lambda u,v:tuple(np.array(W2(i,edge(i)+sg*.72))+f*(np.array([r.N[i][1],-r.N[i][0]])*v+np.array(r.N[i])*-u)); L_=lambda *z:path([C(*t) for t in z],.07,WHITE)
                for cx in(-.36,.36): L_(*[(cx+.23*math.cos(t),.55*math.sin(t)) for t in np.linspace(0,2*math.pi,13)])
                L_((-.36,0),(-.14,.75),(.24,.75),(.02,0),(-.36,0)); L_((.02,0),(-.18,1.0)); L_((.36,0),(.22,1.05),(.34,1.1)); L_((-.27,1.0),(-.09,1.0))
        if k_=='b':
            for i in(i0,i1): path([W2(i,edge(i)),W2(i,edge(i)+sg*1.75)],.09,WHITE)
    for q in GP.PADS:
        for a,b,c_,d_ in zip(q[0],q[0][1:],q[1],q[1][1:]): o.poly(0,[a,b,d_,c_],COURSE,250)
    places(o,MID,path,S,poles,CG)
    # ---- mouths
    COL=[shapely.ops.substring(LineString((np.array(GP._D[r_]['line'],float).reshape(-1,2)/10).tolist()),a_,b_) for r_,a_,b_ in GP.COURSE_AT]
    for p_,w_ in GP.COURSES:
        for a,b in zip(p_,p_[1:]):
            if o.own((a[0]+b[0])/2,(a[1]+b[1])/2): o.seg(1,a,b,w_,COURSE,128)
    for m in M:
        if m['rank']<2 or signalled(m['x'],m['y'],12) or mini_at(m['x'],m['y'],1) or math.hypot(m['x']-MANOR.NOGIVE[0],m['y']-MANOR.NOGIVE[1])<MANOR.NOGIVE[2] or any(math.hypot(m['x']-a_,m['y']-b_)<r_ for a_,b_,r_ in GP.NOGIVE): continue
        h=m['h']
        for l_ in COL:      # the give-way lines lie along the main road here, not square to the side road
            if l_.distance(Point(m['x'],m['y']))<11: u_=l_.project(Point(m['x'],m['y'])); p_,q_=l_.interpolate(max(0,u_-6)),l_.interpolate(u_+6); n_=math.atan2(q_.y-p_.y,q_.x-p_.x)+math.pi/2; h=n_ if math.cos(n_-h)>0 else n_+math.pi
        c,q=math.cos(h),math.sin(h); w=m['w']; lx,ly=q,-c     # l: left of a driver coming out
        at=lambda u,v:(m['x']+c*u+lx*v,m['y']+q*u+ly*v)
        def row(u,v0,v1,on,gap,wd):
            k=0
            while v0+k*(on+gap)<v1-.15: a=v0+k*(on+gap); o.seg(2,at(u,a),at(u,min(v1,a+on)),wd,WHITE,int(hsh(m['link'],m['end'])*255)); k+=1
        H=w/2-.12; 
        if GP.COURSE_AT and any(l_.distance(Point(m['x'],m['y']))<11 for l_ in COL):      # pale course across the mouth, in line with the kerbs
            vs=np.arange(-w/2-3.5,w/2+3.5,.5)
            for a,b in zip(vs,vs[1:]):
                if all(shapely.contains_xy(S,*at(-.13,v)) for v in(a,b)): o.seg(1,at(-.13,a),at(-.13,b),.24,COURSE,128)
        if m['ow']==1: row(.15,-H,H,.6,.3,.1)                    # way in only
        else:
            v0=-H if m['ow']==-1 else 0.; row(.12,v0,H,.6,.3,.2); row(.62,v0,H,.6,.3,.2)
            if not m['ow']: row(.12,-H,-.35,.6,.3,.1)
            if m['mrank']>=5 and hsh(m['link'],77)<.35:              # the triangle
                T=[at(5.2,H/2-.62),at(5.2,H/2+.62),at(2.6,H/2)]; T=[at(6.2,H/2-.62),at(6.2,H/2+.62),at(2.9,H/2)] 
                for a in range(3): o.seg(2,T[a],T[(a+1)%3],.16,WHITE,100)
    dash=lambda ps,on,gap,wd: [o.seg(2,*[(p.x,p.y) for p in(g.interpolate(u),g.interpolate(min(g.length,u+on)))],wd,WHITE,205) for g in[LineString(ps)] for u in np.arange(0,g.length-.2,on+gap)]
    for m in RM:
        for q in m['gl']: L=LineString(q); g=max(1,round((L.length-.5+.35)/.95)); w=(L.length-.5+.35)/g-.35; q0=L.interpolate(.25); dash([(q0.x,q0.y),q[-1]] if len(q)<3 else q,w,.35,.3)
        for k,q in m['ln']:
            if k=='c': dash(q,4,2,.13)
            if k=='e': dash(q,3,0,.12)
            if k=='h':
                L=LineString([p[:2] for p in q]); us=[L.project(Point(p[:2])) for p in q]; hw_=lambda u:float(np.interp(u,us,[p[2] for p in q]))
                E=lambda u,f:pt(L,u,f*hw_(u)); vs=np.linspace(0,L.length,max(2,int(L.length/1.5)+1))
                for f in(1,-1): [o.seg(2,E(a,f),E(b,f),.12,WHITE,200) for a,b in zip(vs,vs[1:])]
                for u in np.arange(.8,L.length-.6,1.5):
                    if hw_(u)>.22: o.seg(2,E(u,-1),E(min(L.length,u+.7),1),.16,WHITE,200)
    for q in [(*m['c'],m['r'],m['turn']) for m in RM]+[(q.centroid.x,q.centroid.y,min(2.,max(.8,math.sqrt(q.area/math.pi)*.75)),.5) for q in minis if not mini_at(q.centroid.x,q.centroid.y,-2)]:      # mini-roundabout: a white dome and three arrows
        r=q[2]; c=Point(q[:2]); n=28; E=lambda a,f:(c.x+math.cos(a)*f,c.y+math.sin(a)*f)
        for k in range(n): a,b=2*math.pi*k/n,2*math.pi*(k+1)/n; o.tri(2,[(c.x,c.y),E(a,r),E(b,r)],WHITE,230)
        R=r+.8
        for j in range(3):
            a0=2*math.pi*j/3+q[3]; sw=1.25
            for k in range(8): a,b=a0-k*sw/8,a0-(k+1)*sw/8; o.seg(2,E(a,R),E(b,R),.06+.02*k,WHITE,200)
            a=a0-sw; o.tri(2,[E(a,R-.38),E(a,R+.38),E(a-.75/R,R)],WHITE,200)
    # ---- signals
    for x,y,h,gr,w in stop: o.rect(2,x,y,h,.3,w-.15,WHITE,200,False)
    MANOR.paint(o,WHITE)
    for i in near:                                           # arrows in the lanes before a stop line
        id_,t,g,*_=s.links[i]
        if s.hw[i] not in MAINHW: continue
        for d in(1,-1):
            n,lw,_=split(t,d)
            if n<2: continue
            e=g.interpolate(g.length if d>0 else 0)
            if not signalled(e.x,e.y,16): continue
            for k in range(n):
                for back in(9,30):
                    if back>g.length-3: continue
                    x,y,h=pth(g,g.length-back if d>0 else back,laneoff(t,d,k)*d); arrow(o,x,y,h if d>0 else h+math.pi,'l' if k==0 and n>2 else 'r' if k==n-1 else 's')
    # ---- crossings
    for c,free,d1 in zip(cross,zz,ONE):
        x,y,h,w,ln,sig=c[:6]; f=(math.cos(h),math.sin(h)); l=(-f[1],f[0]); P=lambda u,v:(x+f[0]*u+l[0]*v,y+f[1]*u+l[1]*v)
        if not sig:
            n=max(5,int(round(ln/.6))); n+=1-n%2; q=ln/n
            for k in range(1,n,2): v=-ln/2+q*(k+.5); o.rect(2,*P(0,v),h,w,q*.98,WHITE,230,False)
            for sg in(1,-1):
                k=0
                while k*1.<ln/2-.3: (k or inS(*P(-sg*(w/2+1.1),sg*.1))) and o.rect(2,*P(-sg*(w/2+1.1),sg*(.3+k*1.)),h,.2,.5,WHITE,200,False); k+=1
        else:
            for sg in(1,-1):
                for k in range(int(ln/.6)): o.rect(3,*P(sg*w/2,-ln/2+.3+k*.6),h,.1,.1,STUD,128)
            if not d1 and ln<16 and hsh(x,y)<.8 and math.hypot(x-MANOR.QUIET[0],y-MANOR.QUIET[1])>MANOR.QUIET[2]:
                for sg in(1,-1): q=P(0,sg*(ln/2-.75)); o.text(q[0],q[1],h-sg*math.pi/2,'LOOK LEFT' if any(math.dist(q,z)<1.5 for z in GP.LOOKLEFT) else 'LOOK RIGHT',.32,min(w-.3,2.3),WHITE,200)
        if free:
            for sg in(1,-1):
                for vv,amp in((-ln/2+.35,.32),(ln/2-.67,.32),(-.16,.32))[int(any(math.dist((x,y),q)<3 for q in GP.NOZIG)):2 if d1 and not any(math.dist((x,y),q)<3 for q in GP.MIDZIG) else 3]:
                    for k in range(6 if not d1 else 8 if sg==-d1 else 2):      # in a one-way street none along the middle, and only two on the way out
                        pl=2.15 if not d1 else 2.65; a=sg*(w/2+(1.6 if not sig else 3.2)+k*pl); b=a+sg*(pl-.15); v0,v1=(0,amp) if k%2 else (amp,0); p0,p1=P(a,vv+v0),P(b,vv+v1)
                        if inS(*p0) and inS(*p1) and not mini_at(*p1,-1.2): o.seg(2,p0,p1,.1,WHITE,190)
    # ---- bus cages
    for p in poles:
        x,y,h,cg=p[3],p[4],p[5],p[13]
        if not cg: continue
        f=(math.cos(h),math.sin(h)); l=(-f[1],f[0])            # kerb is on the left, the road to the right
        a,b=-cg*.7,cg*.3; P=lambda u,v:(x+f[0]*u-l[0]*v,y+f[1]*u-l[1]*v); W=2.9; tx=(a+b)/2
        YL=FRESH if shapely.contains_xy(RT,*P(tx,1.)) else YELLOW; ok=lambda q:inS(*q) and not shapely.contains_xy(CZ,*q) and not any(math.hypot(q[0]-z[0],q[1]-z[1])<z[2] for z in GP.NOCAGE)
        k=a
        while k<b-.4:
            e=min(b,k+1.); m=(k+e)/2
            if ok(P(m,W)): o.seg(2,P(k,W),P(e,W),.1,YL,210)
            if not shapely.contains_xy(RT,*P(m,1.)) and ok(P(m,.45)): o.seg(2,P(k,.32),P(min(b,k+2),.32),.2,YL,210)
            k+=2.
        for u in(a,b):
            for v in(.55,1.55,2.45):
                if ok(P(u,v+.25)): o.seg(2,P(u,v),P(u,v+.6),.1,YL,210)
        W2=next((q[2] for q in GP.CAGETEXT if math.hypot(q[0]-x,q[1]-y)<6),None)      # words seen elsewhere in the cage: metres past the pole
        for u,t_,wd_ in([(v,t_,w_) for u_ in W2 for v,t_,w_ in((u_,'BUS',1.9),(u_-3.,'STOP',2.25))] if W2 else ((tx+1.05,'BUS',1.75),(tx-1.05,'STOP',2.1))):       # two rows across the lane, read by whoever drives up (Mapillary 587626826030537)
            q=P(u,W/2+.1)
            if ok(q): o.text(q[0],q[1],h,t_,1.55,wd_,YL,215)
    for e,_ in GP.along([(a,b,c,'b') for a,b,c,_ in GP.REDROAD]) if GP.REDROAD else []:       # coloured bus road, kerb to kerb
        hw_=next(q[3] for q in GP.REDROAD if q[0]==e[0]); l=LineString((np.array(GP._D[e[0]]['line'],float).reshape(-1,2)/10).tolist()); E_=[]
        for u in np.arange(e[1],e[2]+.1,1.5):
            a,b=l.interpolate(u-.5),l.interpolate(u+.5); n_=(-(b.y-a.y),b.x-a.x); c_=l.interpolate(u); r_=[]
            for g_ in(1,-1):
                v=.5
                while v<hw_ and inS(c_.x+g_*n_[0]*(v+.1),c_.y+g_*n_[1]*(v+.1)): v+=.1
                r_.append((c_.x+g_*n_[0]*v,c_.y+g_*n_[1]*v))
            E_.append(r_)
        for a,b in zip(E_,E_[1:]):
            m=[((q[0][0]+q[1][0])/2,(q[0][1]+q[1][1])/2) for q in(a,b)]; o.poly(0,[a[1],b[1],m[1],m[0]],MAROON,128); o.poly(0,[m[0],m[1],b[0],a[0]],MAROON,128)
    RIM=[Polygon(q).buffer(11) for q,_ in GP._R]                # nobody is led across a large ring
    for q in GP.ROUNDELS: roundel(o,*q)
    for x,y,h,w,v0,v1 in GP.RAINBOW:
        P=lambda u,v:(x+math.cos(h)*u-math.sin(h)*v,y+math.sin(h)*u+math.cos(h)*v); v=v0
        while v<v1:
            if inS(*P(0,v+.13)) and inS(*P(0,v+.62)): o.poly(2,[P(-w/2,v),P(w/2,v),P(w/2,v+.75),P(-w/2,v+.75)],RAINBOW,150,uv=[(0,0),(255,0),(255,255),(0,255)])
            v+=.75
    for x,y,h,tx,ht,wd in GP.WORDS: o.text(x,y,h,tx,ht,wd,WHITE,190)
    for c in GP.DASHED:
        g=LineString(c)
        for k in range(int(g.length/1.2)):
            p,q=g.interpolate(k*1.2).coords[0],g.interpolate(k*1.2+.6).coords[0]
            if o.own((p[0]+q[0])/2,(p[1]+q[1])/2): o.seg(2,p,q,.1,WHITE,190)
    for x,y,h,w,d in GP.CYCLE:                                    # cycle boxes before a stop line
        c_,s_=math.cos(h),math.sin(h); P=lambda u,v:(x+c_*u-s_*v,y+s_*u+c_*v)
        if (x,y,h,w,d) in GP.GREENBOX:
            for k in range(3): o.rect(1,*P(d*(k+.5)/3,0),h,d/3,w,GREEN,128,False)
        o.rect(2,*P(d,0),h,.2,w-.15,WHITE,205,False)
        for wx in(-.52,.52):
            r=[(wx+.33*math.cos(t*math.pi/5),-.3+.33*math.sin(t*math.pi/5)) for t in range(11)]
            for a,b in zip(r,r[1:]): o.seg(2,P(d/2+a[1]*1.5,-a[0]*1.2),P(d/2+b[1]*1.5,-b[0]*1.2),.1,WHITE,205)
        for a,b in(((-.52,-.3),(-.2,.28)),((-.2,.28),(.36,.28)),((.36,.28),(-.02,-.3)),((-.02,-.3),(-.52,-.3)),((-.02,-.3),(-.26,.42)),((-.4,.42),(-.12,.42)),((.52,-.3),(.33,.5)),((.33,.5),(.56,.5))): o.seg(2,P(d/2+a[1]*1.5,-a[0]*1.2),P(d/2+b[1]*1.5,-b[0]*1.2),.1,WHITE,205)
    for x,y,h,l_,w,*b_ in GP.BLISTER: o.rect(1,x,y,h,l_,w,TACT if b_ else TACTR,128,foot=True,seg=9)
    for q in GP.WEDGE:
        o.poly(1,q,MAROON,128); a,b=q[0],q[2]; L=math.dist(a,b)
        for k in range(int(L) if len(q)==3 else 0): o.seg(2,(a[0]+(b[0]-a[0])*k/L,a[1]+(b[1]-a[1])*k/L),(a[0]+(b[0]-a[0])*(k+.5)/L,a[1]+(b[1]-a[1])*(k+.5)/L),.1,WHITE,190)
    for x,y,h,_ in GP.LOOKS:
        o.text(x,y,h,'LOOK LEFT',.38,2.1,WHITE,200); P=lambda u,v:(x+math.cos(h)*u-math.sin(h)*v,y+math.sin(h)*u+math.cos(h)*v)
        for a,b in(((.19,1.25),(.19,1.85)),((.19,1.87),(.36,1.62)),((.19,1.87),(.02,1.62))): o.seg(2,P(*a),P(*b),.08,WHITE,200)
    for p_,w_ in GP.LINES:
        for a,b in zip(p_,p_[1:]):
            if o.own((a[0]+b[0])/2,(a[1]+b[1])/2): o.seg(2,a,b,w_,WHITE,190)
    for q in GP.FOOTDASH:
        g=LineString(q)
        for k in range(int(g.length/1.5)): a,b=g.interpolate(k*1.5),g.interpolate(k*1.5+.8); o.rect(2,(a.x+b.x)/2,(a.y+b.y)/2,math.atan2(b.y-a.y,b.x-a.x),.8,.08,WHITE,190,foot=True)
    for q_,h,gap in GP.BOXPOLY:                                    # yellow boxes of any shape
        q=Polygon(q_).intersection(S.buffer(-.75)); q=max(shapely.get_parts(q),key=lambda g:g.area) if not q.is_empty else q
        if q.is_empty or not q.intersects(box(x0,y0,x0+250,y0+250)): continue
        m=q.centroid; lines=[LineString(q.exterior.coords)]
        for a_ in(h+math.pi/4,h-math.pi/4):
            c_,s_=math.cos(a_),math.sin(a_)
            for k in range(-9,10): e=(k+.5)*gap/math.sqrt(2); lines+=[(0,g) for g in shapely.get_parts(LineString([(m.x-s_*e-c_*30,m.y+c_*e-s_*30),(m.x-s_*e+c_*30,m.y+c_*e+s_*30)]).intersection(q)) if g.geom_type=='LineString' and g.length>.3]
        for n,l in enumerate(lines):
            c=list((l[1] if n else l).segmentize(3.).coords)
            for p,r in zip(c,c[1:]): o.seg(2,p,r,.15 if n==0 else .1,YELLOW,205)
    for a,b,wd,gap,*off in GP.BOXES:                                # yellow boxes
        L=math.hypot(b[0]-a[0],b[1]-a[1]); u=((b[0]-a[0])/L,(b[1]-a[1])/L); q=Polygon([a,b,(b[0]-u[1]*wd,b[1]+u[0]*wd),(a[0]-u[1]*wd,a[1]+u[0]*wd)]).intersection(box(*a,*a).buffer(99) if off else S.buffer(-.3))
        if not q.intersects(box(x0,y0,x0+250,y0+250)): continue
        lines=[LineString(q.exterior.coords)]
        for sg in(1,-1):
            for k in range(-int(wd/gap)-1,int((L+wd)/gap)+2):
                e=k*gap; lines.append(LineString([(a[0]+u[0]*e,a[1]+u[1]*e),(a[0]+u[0]*(e+sg*wd)-u[1]*wd,a[1]+u[1]*(e+sg*wd)+u[0]*wd)]).intersection(q))
        for n,l in enumerate(lines):
            c=list(l.segmentize(3.).coords) if l.geom_type=='LineString' and not l.is_empty else []
            for p,r in zip(c,c[1:]):
                if o.own((p[0]+r[0])/2,(p[1]+r[1])/2): o.seg(2,p,r,.15 if n==0 else .1,YELLOW,205)
    # ---- yellow lines beside the kerb, gullies
    kr=S.intersection(box(x0-3,y0-3,x0+253,y0+253)) if not S.is_empty else S
    cell=box(x0,y0,x0+250,y0+250); noy=shapely.union_all([p for e,p in GP.along([*GP.NOYELLOW,*GP.REDGAP])]+[p.buffer(.6) for _,p in GP.reserve(GP.NOLINE)]+[Polygon(p).buffer(.9) for p in GP.BARE]); yy=shapely.union_all([p for e,p in GP.along(GP.YESYELLOW)]); shapely.prepare(yy); rd=shapely.union_all([p for e,p in GP.along(GP.REDROUTE)]); shapely.prepare(rd); eds=[(e,p) for e,p in GP.along(GP.EDGE) if p.intersects(cell)]
    for (e,p),(_,wide) in zip(GP.along(GP.ADVISORY,5.),GP.along(GP.ADVISORY,14)):                      # advisory cycle lane: 4 m of line, 2 m of gap, a cycle every 60 m
        if not wide.intersects(cell): continue
        for ls in shapely.get_parts(shapely.intersection(S.buffer(-e[4],quad_segs=3).simplify(.03).boundary,p)):
            if ls.geom_type!='LineString' or ls.length<8: continue
            for k in range(int(ls.length/6)):
                a,b=(np.array(ls.interpolate(k*6+z).coords[0]) for z in(0,4))
                if not o.own(*((a+b)/2)) or shapely.contains_xy(CZ,*((a+b)/2)): continue
                o.seg(2,a,b,.1,WHITE,200)
                if k%10!=min(4,int(ls.length/6)-1): continue
                t=(b-a)/4; n=np.array([-t[1],t[0]]); m=(a+b)/2
                if not S.contains(Point(m+n*1.2)) or S.boundary.distance(Point(m+n*.8))>S.boundary.distance(Point(m-n*.8)): n=-n        # n: towards the kerb
                t=np.array([n[1],-n[0]]); C=lambda u,v:m+n*(.72-u)+t*v; L_=lambda *z:[o.seg(2,C(*i),C(*j),.07,WHITE,195) for i,j in zip(z,z[1:])]
                for cx in(-.36,.36): L_(*[(cx+.23*math.cos(w),.55*math.sin(w)) for w in np.linspace(0,2*math.pi,13)])
                L_((-.36,0),(-.14,.75),(.24,.75),(.02,0),(-.36,0)); L_((.02,0),(-.18,1.0)); L_((.36,0),(.22,1.05),(.34,1.1)); L_((-.27,1.0),(-.09,1.0))
    for e,p in eds:                                             # solid white line of a cycle lane
        for ls in shapely.get_parts(shapely.intersection(S.buffer(-e[4],quad_segs=3).simplify(.03).boundary,p)):
            if ls.geom_type!='LineString' or ls.length<8: continue
            c=np.array(shapely.segmentize(ls,6.).coords)
            for a,b in zip(c,c[1:]):
                if o.own((a[0]+b[0])/2,(a[1]+b[1])/2) and not shapely.contains_xy(CZ,*((a+b)/2)): o.seg(2,a,b,e[5] if len(e)>5 else .15,WHITE,205)
    one=shapely.union_all([p for e,p in GP.along(GP.SINGLERED)]); shapely.prepare(one)
    for r,ins,wr in((0,.28,0),(1,.42,0),(2,.33,1),(3,.53,1)):      # yellow lines; then the red ones, 10 cm wide and a hand's breadth further out (photographs 2025)
        if wr and rd.is_empty: continue
        B=S.buffer(-ins,quad_segs=3).simplify(.03).boundary
        for ls in shapely.get_parts(B):
            if ls.is_empty or ls.geom_type not in('LineString','LinearRing'): continue
            c=np.array(shapely.segmentize(ls,6.).coords); mid=(c[1:]+c[:-1])/2
            for k in range(len(mid)):
                x,y=mid[k]
                if not o.own(x,y): continue
                L=math.hypot(*(c[k+1]-c[k]))
                j=s.lt.nearest(Point(x,y)); hw=s.hw[j]
                if hw in('service','track','pedestrian'): continue
                if r==0:                                       # gullies about every 25 m
                    q=math.floor(hsh(round(c[k][0]*4),round(c[k][1]*4))*7)
                    if q==0 and L>1.2: o.rect(3,x,y,math.atan2(*(c[k+1]-c[k])[::-1]),.5,.42,GULLY,int(hsh(x*9,y*9)*255))
                if shapely.contains_xy(CZ,x,y) or shapely.contains_xy(CG,x,y) and not shapely.contains_xy(rd,x,y) and not any(len(q)>3 and math.hypot(x-q[0],y-q[1])<q[2] for q in GP.NOCAGE) or shapely.contains_xy(BY,x,y) or shapely.contains_xy(noy,x,y): continue
                if len(sv.IT.query(Point(x,y).buffer(.9),'intersects')): continue
                town=s.town_at(j); nm=s.links[j][1].get('name','x'); dm=min((math.hypot(m['x']-x,m['y']-y) for m in M if m['rank']>=2),default=99)
                yes=town>.45 or dm<11 or (hw in MAINHW and hsh(sum(map(ord,nm)),round(s.links[j][0]))<.45)
                if yes and len(slots) and dm>8 and np.hypot(slots[:,0]-x,slots[:,1]-y).min()<4.2: yes=False
                yes=yes or shapely.contains_xy(yy,x,y) or any(math.hypot(x-a,y-b)<q for a,b,q in MANOR.YELLOW)
                rr=shapely.contains_xy(rd,x,y) and (hw in MAINHW or dm<9)
                if not wr and not rr and rd.distance(Point(x,y))<.7 and (hw in MAINHW or dm<9.7): continue      # the red line already runs here
                if bool(rr)!=bool(wr): continue
                if wr and shapely.contains_xy(one,x,y):
                    if r==2: continue
                    o.seg(2,c[k],c[k+1],.13,RED,int(hsh(sum(map(ord,nm)),3)*255)); continue
                if yes or rr: o.seg(2,c[k],c[k+1],.1 if rr else .055,RED if rr else YELLOW,int(hsh(sum(map(ord,nm)),3)*255))
    # ---- blister paving where the kerb is down, covers in the footway
    for m in M:
        if m['rank']<2: continue
        for x,y,r in dr:
            if math.hypot(x-m['x'],y-m['y'])>m['w']/2+5.5 or r>1.2: continue
            a=math.atan2(y-(m['y']+math.sin(m['h'])*1.6),x-(m['x']+math.cos(m['h'])*1.6)); 
            if hsh(m['link'],m['end'],5)<.7 and not any(math.dist((m['x'],m['y']),z[:2])<z[2] for z in GP.NOGIVE) and not any(q.contains(Point(x,y)) for q in(*RIM,*[Polygon(e[0]).buffer(1.) for e in GP.STEPS])): o.rect(1,x+math.cos(a)*.62,y+math.sin(a)*.62,a,.8,2.,TACT,128,foot=True,seg=9)
    for c,d1 in zip(cross,ONE):
        x,y,h,w,ln=c[:5]
        for sg in(1,-1):
            a=h+sg*math.pi/2; d=ln/2+.62; o.rect(1,x+math.cos(a)*d,y+math.sin(a)*d,a,.8,w,TACT if any(math.dist((x,y),z)<3 for z in GP.BUFFTACT) or d1 and not any(math.dist((x,y),z)<3 for z in GP.MIDZIG) else TACTR,128,foot=True,seg=9)
    for i in near:
        id_,t,g,*_=s.links[i]; w=width(t)/2
        if s.hw[i] in('service','track','pedestrian'): continue
        u=5+hsh(id_,61)*20; k=0
        while u<g.length-5:
            k+=1; sd=1 if hsh(id_,k,62)<.5 else -1; x,y,h=pth(g,u,sd*(w+.7+hsh(id_,k,63)*1.1)); a=hsh(id_,k,64)
            if o.own(x,y) and not inS(x,y): o.rect(3,x,y,h,.62 if a<.4 else .3,.48 if a<.4 else .2,COVER,int(a*255),foot=True)
            u+=7+hsh(id_,k,65)*24
    return o.done()
def places(o,MID,path,S,poles,CG):
    """what GP names by route and s: painted middles, cycle tracks behind the kerb, words, boxes, red bus stops"""
    LN=lambda id:LineString((np.array(GP._D[id]['line'],float).reshape(-1,2)/10).tolist()); GP.along([]); BB=box(*o.b).buffer(40)
    near=lambda l,a,b:shapely.ops.substring(l,a,b).intersects(BB)
    def fseg(a,b,w):                                          # a stroke on the footway
        d=math.dist(a,b)
        if d>.03: n=(-(b[1]-a[1])/d*w/2,(b[0]-a[0])/d*w/2); o.poly(2,[(a[0]+n[0],a[1]+n[1]),(a[0]-n[0],a[1]-n[1]),(b[0]-n[0],b[1]-n[1]),(b[0]+n[0],b[1]+n[1])],WHITE,200,foot=True)
    if MID:
        T=STRtree(MID)
        for id,a,b,wd,red,turn in GP.MIDDLE:
            l=LN(id)
            if not near(l,a,b): continue
            U=np.arange(a,b+1.); Q=[]; hit=[]
            for u in U:
                p=l.interpolate(u); x,y,h=pth(l,u,0); n=(-math.sin(h),math.cos(h)); r=LineString([(x-n[0]*14,y-n[1]*14),(x+n[0]*4,y+n[1]*4)]); v=[r.project(shapely.intersection(r,MID[i]).centroid)-14 for i in T.query(r,'intersects')]
                Q.append((x,y,*n)); hit.append(np.median(v) if v else np.nan)
            hit=np.array(hit); ok=~np.isnan(hit)
            if ok.sum()<8: continue
            f=np.where(ok)[0]; m=np.interp(np.arange(len(U)),f,hit[f]); m=np.convolve(np.pad(m,4,'edge'),np.ones(9)/9,'valid'); lo,hi=f[0],f[-1]
            has=lambda k:lo<=k<=hi and abs(f-k).min()<8
            def E(k,s):
                k=min(max(k,lo),hi); i=int(min(k,len(U)-2)); t=k-i; g=wd/2*min(1,(U[0]+k-a+.6)/6,(b-U[0]-k+.6)/6); P=[(Q[j][0]+Q[j][2]*(m[j]+s*g),Q[j][1]+Q[j][3]*(m[j]+s*g)) for j in(i,i+1)]; return (P[0][0]*(1-t)+P[1][0]*t,P[0][1]*(1-t)+P[1][1]*t)
            for k in range(0,len(U)-3,2):
                if not has(k) or not has(k+2): continue
                u=a+k; tl=any(p<=u<q for p,q in turn)
                if any(p<=u<q for p,q in red) and not tl:
                    q=[E(k,-1),E(k+2,-1),E(k+2,1),E(k,1)]; c=np.mean(q,0)
                    if shapely.contains_xy(S,*c): o.poly(0,q,MAROON,128)
                if k%8<6:
                    for s in(1,-1): path([E(k,s),E(k+1,s),E(k+2,s)],.12,WHITE)
                if k%4==0 and not tl and 2<k<len(U)-4: path([E(k,-1),E(k+.7,1)],.2,WHITE)
            for p,q in turn:
                k=(p+q)/2-a
                if has(k): c,d=E(k,0),E(k+1,0); arrow(o,*c,math.atan2(d[1]-c[1],d[0]-c[0]),'r')
    for id,a,b,sd,v0,v1,_,line,every in GP.TRACK:
        l=LN(id); sg=1 if sd=='l' else -1
        if not near(l,a,b): continue
        def K(u,v):                                             # v metres behind the kerb
            x,y,h=pth(l,u,0); n=(-math.sin(h)*sg,math.cos(h)*sg); w=.5
            while w<14 and shapely.contains_xy(S,x+n[0]*w,y+n[1]*w): w+=.05
            return (x+n[0]*(w+v),y+n[1]*(w+v)),w
        for u in np.arange(a,b-1.9,2.):
            if line and not(line==2 and int((u-a)/2)%3==2):
                (p,w0),(q,w1)=K(u,v1-.1),K(u+2,v1-.1)
                if abs(w0-w1)<.6 and w0<13: fseg(p,q,.1)
        for u in np.arange(a+every/2,b-2,every) if every else ():
            (p,w0),(q,w1)=K(u-1,(v0+v1)/2),K(u+1,(v0+v1)/2)
            if abs(w0-w1)<.4 and w0<13:
                h=math.atan2(q[1]-p[1],q[0]-p[0]); c=((p[0]+q[0])/2,(p[1]+q[1])/2); C=lambda e,f:(c[0]+math.sin(h)*e+math.cos(h)*f,c[1]-math.cos(h)*e+math.sin(h)*f)
                if o.own(*c): cycle(lambda z,y_:fseg(C(*z),C(*y_),.07))
    for id,a,b,W_ in GP.LANES:
        l=LN(id)
        if not near(l,a,b): continue
        for P_,on,gap in W_:
            u=P_[0][0]; O_=lambda u:np.interp(u,[p[0] for p in P_],[p[1] for p in P_])
            while u<P_[-1][0]-.3:
                e=min(P_[-1][0],u+on); p,q=pt(l,u,O_(u)),pt(l,e,O_(e)); u=e+gap
                if o.own((p[0]+q[0])/2,(p[1]+q[1])/2): o.seg(2,p,q,.1,WHITE,190)
    for x,y,h in GP.ROUND:
        if o.own(x,y): roundel(o,x,y,h)
    for id,u,of,what,*z in GP.MARKS:
        x,y,h=pth(LN(id),u,of)
        if what=='20': roundel(o,x,y,h) if o.own(x,y) else 0
        elif what in('s','l','r','sl','sr','bl','br'): arrow(o,x,y,h,what)
        else: o.text(x,y,h,what,z[0],z[1],WHITE,190)
    for id,a,b,gap in GP.BOXED:
        l=LN(id)
        if not near(l,a,b): continue
        p,q=pth(l,a,-5.1),pth(l,b,-5.1); L=math.dist(p[:2],q[:2]); f=((q[0]-p[0])/L,(q[1]-p[1])/L); wd=12
        z=Polygon([p[:2],q[:2],(q[0]-f[1]*wd,q[1]+f[0]*wd),(p[0]-f[1]*wd,p[1]+f[0]*wd)]).intersection(S.buffer(-.3)); m=Point(pth(l,(a+b)/2,0)[:2]); z=next((g for g in shapely.get_parts(z) if g.distance(m)<.1),Polygon())
        if z.is_empty: continue
        G_=[LineString(z.exterior.coords)]
        for sg in(1,-1):
            for k in range(-int(wd/gap)-1,int((L+wd)/gap)+2): e=k*gap; G_.append(LineString([(p[0]+f[0]*e,p[1]+f[1]*e),(p[0]+f[0]*(e+sg*wd)-f[1]*wd,p[1]+f[1]*(e+sg*wd)+f[0]*wd)]).intersection(z))
        for n,g in enumerate(G_):
            c=list(g.segmentize(3.).coords) if g.geom_type=='LineString' and not g.is_empty else []
            for i,j in zip(c,c[1:]):
                if o.own((i[0]+j[0])/2,(i[1]+j[1])/2): o.seg(2,i,j,.2 if n==0 else .15,FRESH,205)
    for id,u in GP.REDSTOP:
        x,y,_=pth(LN(id),u,0); q=min((p for p in poles if p[13]),key=lambda p:math.hypot(p[3]-x,p[4]-y),default=None)
        if q is None or math.hypot(q[3]-x,q[4]-y)>12: continue
        x,y,h,cg=q[3],q[4],q[5],q[13]; f=(math.cos(h),math.sin(h)); P=lambda a,v:(x+f[0]*a+f[1]*v,y+f[1]*a-f[0]*v); k=-cg*.7
        while k<cg*.3-.1:
            e=min(cg*.3,k+2.5)
            if shapely.contains_xy(S,*P((k+e)/2,1.2)): o.poly(0,[P(k,.5),P(e,.5),P(e,2.9),P(k,2.9)],MAROON,128)
            k=e
def cycle(L2):
    """a bicycle, 1 m across and 2 m long, as strokes"""
    Z=[[(cx+.23*math.cos(t),.55*math.sin(t)) for t in np.linspace(0,2*math.pi,13)] for cx in(-.36,.36)]+[[(-.36,0),(-.14,.75),(.24,.75),(.02,0),(-.36,0)],[(.02,0),(-.18,1.)],[(.36,0),(.22,1.05),(.34,1.1)],[(-.27,1.),(-.09,1.)]]
    for z in Z:
        for a,b in zip(z,z[1:]): L2(a,b)
def pt(g,u,of): x,y,h=pth(g,u,of); return (x,y)
def pth(g,u,of):
    L=g.length; u=min(max(u,0),L); p=g.interpolate(u); a=g.interpolate(max(0,u-1.5)); b=g.interpolate(min(L,u+1.5)); h=math.atan2(b.y-a.y,b.x-a.x); return p.x-math.sin(h)*of,p.y+math.cos(h)*of,h
def roundel(o,x,y,h):
    n=24; c,s=math.cos(h),math.sin(h); q=lambda v:math.copysign(abs(v)**.75,v); E=lambda a,f:(x+c*q(math.sin(a))*2.15*f-s*q(math.cos(a))*.8*(f*.98 if f<1 else 1),y+s*q(math.sin(a))*2.15*f+c*q(math.cos(a))*.8*(f*.98 if f<1 else 1))      # 4.3 m, blunt ends
    for k in range(n):
        a,b=2*math.pi*k/n,2*math.pi*(k+1)/n; o.tri(2,[E(a,1),E(b,1),E(b,.86)],WHITE,180); o.tri(2,[E(a,1),E(b,.86),E(a,.86)],WHITE,180)
    o.text(x,y,h,'20',2.2,.95,WHITE,180)
def arrow(o,x,y,h,k):
    c,s=math.cos(h),math.sin(h); P=lambda q:[(x+c*a-s*b,y+s*a+c*b) for a,b in q]
    if not o.own(x,y): return
    if k in('bl','br'): return arrow(o,x,y,h+(.42 if k=='bl' else -.42),'s')      # bear left, bear right: the straight one turned
    if len(k)==2:                                           # straight on and to one side: the turning head leaves the shaft half way
        g=1 if k=='sl' else -1
        for q in([(-2,-.075),(.9,-.075),(.9,.075),(-2,.075)],[(.9,-.4),(2,0),(.9,.4)],[(-.75,.05*g),(-.1,.42*g),(-.22,.55*g),(-1.,.05*g)],[(-.62,.42*g),(.3,.38*g),(.12,1.02*g)]): o.poly(2,P(q if g>0 else q[::-1]),WHITE,190)
    elif k=='s':
        o.poly(2,P([(-2,-.075),(.9,-.075),(.9,.075),(-2,.075)]),WHITE,190); o.poly(2,P([(.9,-.4),(2,0),(.9,.4)]),WHITE,190)
    else:
        g=1 if k=='l' else -1
        for q in([(-2,-.075),(.2,-.075),(.2,.075),(-2,.075)],[(.2,-.075),(1.,.3*g),(.8,.42*g),(.2,.075)],[(.35,.35*g),(1.3,.1*g),(1.25,.85*g)]): o.poly(2,P(q),WHITE,190)

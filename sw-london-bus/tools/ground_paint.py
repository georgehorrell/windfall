"""Road paint and ironwork for tools/ground_bake.py. Every item belongs to the cell its centre lies in.
Vertex: x, y (world m), mode, u, v, up (cm above height()), rnd.  Drawn in list order: patches, seams, paint, ironwork."""
import math,collections,json,gzip,os
import numpy as np, shapely
from shapely.geometry import Polygon,LineString,Point,box
from shapely.strtree import STRtree
import ground_places as GP
WHITE,YELLOW,PATCH,TAR,COVER,ROUND,GULLY,TACT,TACTR,BUFF,STUD=range(11)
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
        if not o.own(*c): return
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
    zz=[]; czone=[]
    for c in cross:
        x,y,h,w,ln,sig,si=c[:7]; free=not(sig and si>=0 and net['signals'][si][3] not in('ped','crossing','pelican','puffin')); L=(17.5 if free else 2.5)+w/2
        q=LineString([(x-math.cos(h)*L,y-math.sin(h)*L),(x+math.cos(h)*L,y+math.sin(h)*L)]).buffer(ln/2+.6,cap_style='flat'); czone.append(q); zz.append(free)
    cage=[]
    for p in poles:
        x,y,h,cg=p[3],p[4],p[5],p[13]
        if cg: cage.append(LineString([(x-math.cos(h)*cg*.72,y-math.sin(h)*cg*.72),(x+math.cos(h)*cg*.28,y+math.sin(h)*cg*.28)]).buffer(3.1,cap_style='flat'))
    CZ=shapely.union_all(czone) if czone else Polygon(); CG=shapely.union_all(cage) if cage else Polygon(); shapely.prepare(CZ); shapely.prepare(CG)
    mi=s.mt.query(BB); M=[s.mouths[i] for i in mi]; byl=collections.defaultdict(list)
    for m in M: byl[m['link'],m['end']].append(m)
    sl=np.array([[l[0],l[1]] for l in stop]).reshape(-1,2)
    signalled=lambda x,y,r=9:len(sl)>0 and np.hypot(sl[:,0]-x,sl[:,1]-y).min()<r
    # ---- lines along each road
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
        n,lw,back=split(t,1); 
        lines=[]                                                 # (offset, mark, gap, width, from, to)
        if not ow and w>=5.5:
            if main:
                sg0=signalled(*g.interpolate(a0).coords[0]); sg1=signalled(*g.interpolate(a1).coords[0]); bend=False
                lines.append((0,2,4,.1,a0,a1))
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
                    c=((a[0]+b[0])/2,(a[1]+b[1])/2)
                    if o.own(*c) and not shapely.contains_xy(CZ,*c) and inS(*c): o.seg(2,a,b,wd,WHITE,r)
        # roundels, arrows, patches, covers
        lim=str(t.get('maxspeed','20 mph'))
        if main and lim.startswith('20') and L>45 and hsh(id_,9)<.22:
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
        u=6+rn(2)*60; k=1000
        while u<L-6:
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
            if shapely.distance(CZ,Point(q['x'],q['y']))<14: continue      # zig-zags run here
            for sg in(1,-1): path([P(d*(l+.5+k*2),sg*(w*(1-k/5)+.1)) for k in range(6)],.1,WHITE)
            for k in range(1,5): v=w*(1-(k-.3)/5); path([P(d*(l+.4+k*2-.9),-v),P(d*(l+.4+k*2-.2),v)],.15,WHITE)
        for sg in(1,-1): path([P(u,sg*(w+.22)) for u in np.linspace(-l,l,4)],.1,WHITE)
    # ---- mouths
    for m in M:
        if m['rank']<2 or signalled(m['x'],m['y'],12): continue
        h=m['h']; c,q=math.cos(h),math.sin(h); w=m['w']; lx,ly=q,-c     # l: left of a driver coming out
        at=lambda u,v:(m['x']+c*u+lx*v,m['y']+q*u+ly*v)
        def row(u,v0,v1,on,gap,wd):
            k=0
            while v0+k*(on+gap)<v1-.15: a=v0+k*(on+gap); o.seg(2,at(u,a),at(u,min(v1,a+on)),wd,WHITE,int(hsh(m['link'],m['end'])*255)); k+=1
        H=w/2-.12; 
        if m['ow']==1: row(.15,-H,H,.6,.3,.1)                    # way in only
        else:
            v0=-H if m['ow']==-1 else 0.; row(.12,v0,H,.6,.3,.2); row(.62,v0,H,.6,.3,.2)
            if not m['ow']: row(.12,-H,-.35,.6,.3,.1)
            if m['mrank']>=5 and hsh(m['link'],77)<.35:              # the triangle
                T=[at(5.2,H/2-.62),at(5.2,H/2+.62),at(2.6,H/2)]; T=[at(6.2,H/2-.62),at(6.2,H/2+.62),at(2.9,H/2)] 
                for a in range(3): o.seg(2,T[a],T[(a+1)%3],.16,WHITE,100)
    for q in minis:                                          # mini-roundabout: a white dome and three arrows
        c=q.centroid; r=min(2.,max(.8,math.sqrt(q.area/math.pi)*.75)); n=24; E=lambda a,f:(c.x+math.cos(a)*f,c.y+math.sin(a)*f)
        for k in range(n): a,b=2*math.pi*k/n,2*math.pi*(k+1)/n; o.tri(2,[(c.x,c.y),E(a,r),E(b,r)],WHITE,230)
        R=r+1.15
        for j in range(3):
            a0=2*math.pi*j/3+.5
            for k in range(5): a,b=a0-k*.75/5,a0-(k+1)*.75/5; o.seg(2,E(a,R),E(b,R),.18,WHITE,200)
            a=a0-.75; o.tri(2,[E(a,R-.38),E(a,R+.38),E(a-.75/R,R)],WHITE,200)
    # ---- signals
    for x,y,h,gr,w in stop: o.rect(2,x,y,h,.3,w-.15,WHITE,200,False)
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
    for c,free in zip(cross,zz):
        x,y,h,w,ln,sig=c[:6]; f=(math.cos(h),math.sin(h)); l=(-f[1],f[0]); P=lambda u,v:(x+f[0]*u+l[0]*v,y+f[1]*u+l[1]*v)
        if not sig:
            n=max(5,int(round(ln/.6))); n+=1-n%2; q=ln/n
            for k in range(1,n,2): v=-ln/2+q*(k+.5); o.rect(2,*P(0,v),h,w,q*.98,WHITE,230,False)
            for sg in(1,-1):
                k=0
                while k*1.<ln/2-.3: o.rect(2,*P(-sg*(w/2+1.1),sg*(.3+k*1.)),h,.2,.5,WHITE,200,False); k+=1
        else:
            for sg in(1,-1):
                for k in range(int(ln/.6)): o.rect(3,*P(sg*w/2,-ln/2+.3+k*.6),h,.1,.1,STUD,128)
            if ln<16 and hsh(x,y)<.8:
                for sg in(1,-1): q=P(0,sg*(ln/2-.75)); o.text(q[0],q[1],h-sg*math.pi/2,'LOOK RIGHT',.32,min(w-.3,2.3),WHITE,200)
        if free:
            for sg in(1,-1):
                for vv,amp in((-ln/2+.35,.32),(ln/2-.67,.32),(-.16,.32)):
                    for k in range(6):
                        a=sg*(w/2+(1.6 if not sig else 3.2)+k*2.15); b=a+sg*2.; v0,v1=(0,amp) if k%2 else (amp,0); p0,p1=P(a,vv+v0),P(b,vv+v1)
                        if inS(*p0) and inS(*p1): o.seg(2,p0,p1,.1,WHITE,190)
    # ---- bus cages
    for p in poles:
        x,y,h,cg=p[3],p[4],p[5],p[13]
        if not cg: continue
        f=(math.cos(h),math.sin(h)); l=(-f[1],f[0])            # kerb is on the left, the road to the right
        a,b=-cg*.7,cg*.3; P=lambda u,v:(x+f[0]*u-l[0]*v,y+f[1]*u-l[1]*v); W=2.9; tx=(a+b)/2
        ok=lambda q:inS(*q) and not shapely.contains_xy(CZ,*q)
        k=a
        while k<b-.4:
            e=min(b,k+1.); m=(k+e)/2
            if abs(m-tx)>2.6 and ok(P(m,W)): o.seg(2,P(k,W),P(e,W),.1,YELLOW,210)
            if ok(P(m,.45)): o.seg(2,P(k,.32),P(min(b,k+2),.32),.2,YELLOW,210)
            k+=2.
        for u in(a,b):
            for v in(.55,1.55,2.45):
                if ok(P(u,v+.25)): o.seg(2,P(u,v),P(u,v+.6),.1,YELLOW,210)
        q=P(tx,W-.32)
        if ok(q): o.text(q[0],q[1],h-math.pi/2,'BUS STOP',.62,4.4,YELLOW,215)
    # ---- yellow lines beside the kerb, gullies
    kr=S.intersection(box(x0-3,y0-3,x0+253,y0+253)) if not S.is_empty else S
    cell=box(x0,y0,x0+250,y0+250); noy=shapely.union_all([p for e,p in GP.along(GP.NOYELLOW)]); eds=[(e,p) for e,p in GP.along(GP.EDGE) if p.intersects(cell)]
    for e,p in eds:                                             # solid white line of a cycle lane
        for ls in shapely.get_parts(shapely.intersection(S.buffer(-e[4],quad_segs=3).simplify(.03).boundary,p)):
            if ls.geom_type!='LineString' or ls.length<8: continue
            c=np.array(shapely.segmentize(ls,6.).coords)
            for a,b in zip(c,c[1:]):
                if o.own((a[0]+b[0])/2,(a[1]+b[1])/2) and not shapely.contains_xy(CZ,*((a+b)/2)): o.seg(2,a,b,.15,WHITE,205)
    for r,ins in((0,.28),(1,.42)):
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
                if shapely.contains_xy(CZ,x,y) or shapely.contains_xy(CG,x,y) or shapely.contains_xy(BY,x,y) or shapely.contains_xy(noy,x,y): continue
                if len(sv.IT.query(Point(x,y).buffer(.9),'intersects')): continue
                town=s.town_at(j); nm=s.links[j][1].get('name','x'); dm=min((math.hypot(m['x']-x,m['y']-y) for m in M if m['rank']>=2),default=99)
                yes=town>.45 or dm<11 or (hw in MAINHW and hsh(sum(map(ord,nm)),round(s.links[j][0]))<.45)
                if yes and len(slots) and dm>8 and np.hypot(slots[:,0]-x,slots[:,1]-y).min()<4.2: yes=False
                if yes: o.seg(2,c[k],c[k+1],.055,YELLOW,int(hsh(sum(map(ord,nm)),3)*255))
    # ---- blister paving where the kerb is down, covers in the footway
    for m in M:
        if m['rank']<2: continue
        for x,y,r in dr:
            if math.hypot(x-m['x'],y-m['y'])>m['w']/2+5.5 or r>1.2: continue
            a=math.atan2(y-(m['y']+math.sin(m['h'])*1.6),x-(m['x']+math.cos(m['h'])*1.6)); 
            if hsh(m['link'],m['end'],5)<.7: o.rect(1,x+math.cos(a)*.62,y+math.sin(a)*.62,a,.8,2.,TACT,128,foot=True,seg=9)
    for c in cross:
        x,y,h,w,ln=c[:5]
        for sg in(1,-1):
            a=h+sg*math.pi/2; d=ln/2+.62; o.rect(1,x+math.cos(a)*d,y+math.sin(a)*d,a,.8,w,TACTR if c[5] or 1 else TACT,128,foot=True,seg=9)
    for i in near:
        id_,t,g,*_=s.links[i]; w=width(t)/2
        if s.hw[i] in('service','track','pedestrian'): continue
        u=5+hsh(id_,61)*20; k=0
        while u<g.length-5:
            k+=1; sd=1 if hsh(id_,k,62)<.5 else -1; x,y,h=pth(g,u,sd*(w+.7+hsh(id_,k,63)*1.1)); a=hsh(id_,k,64)
            if o.own(x,y) and not inS(x,y): o.rect(3,x,y,h,.62 if a<.4 else .3,.48 if a<.4 else .2,COVER,int(a*255),foot=True)
            u+=7+hsh(id_,k,65)*24
    return o.done()
def pt(g,u,of): x,y,h=pth(g,u,of); return (x,y)
def pth(g,u,of):
    L=g.length; u=min(max(u,0),L); p=g.interpolate(u); a=g.interpolate(max(0,u-1.5)); b=g.interpolate(min(L,u+1.5)); h=math.atan2(b.y-a.y,b.x-a.x); return p.x-math.sin(h)*of,p.y+math.cos(h)*of,h
def roundel(o,x,y,h):
    n=20; c,s=math.cos(h),math.sin(h); E=lambda a,f:(x+c*math.sin(a)*1.75*f-s*math.cos(a)*.75*(f if f==1 else f*.98),y+s*math.sin(a)*1.75*f+c*math.cos(a)*.75*f)
    for k in range(n):
        a,b=2*math.pi*k/n,2*math.pi*(k+1)/n; o.tri(2,[E(a,1),E(b,1),E(b,.86)],WHITE,180); o.tri(2,[E(a,1),E(b,.86),E(a,.86)],WHITE,180)
    o.text(x,y,h,'20',1.7,.95,WHITE,180)
def arrow(o,x,y,h,k):
    c,s=math.cos(h),math.sin(h); P=lambda q:[(x+c*a-s*b,y+s*a+c*b) for a,b in q]
    if not o.own(x,y): return
    if k=='s':
        o.poly(2,P([(-2,-.075),(.9,-.075),(.9,.075),(-2,.075)]),WHITE,190); o.poly(2,P([(.9,-.4),(2,0),(.9,.4)]),WHITE,190)
    else:
        g=1 if k=='l' else -1
        for q in([(-2,-.075),(.2,-.075),(.2,.075),(-2,.075)],[(.2,-.075),(1.,.3*g),(.8,.42*g),(.2,.075)],[(.35,.35*g),(1.3,.1*g),(1.25,.85*g)]): o.poly(2,P(q),WHITE,190)

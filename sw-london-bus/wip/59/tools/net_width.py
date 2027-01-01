"""Measured kerbs of the R68 and the 33 (tools/net_width_data.py), as a sideways shift of everything that lies along them.
World in net_common.py calls apply(): the street's links move to the middle between the measured kerbs, the carriageway gets their width.
python3 tools/net_width.py [list]    last step on a finished net, once: lanes, bus lines, stops, signals, crossings, posts and parked cars follow; then net_beside.py and ground_bake.py. 'list': only the table of what changes and the check against the houses."""
import json,gzip,math,os,sys,glob
import numpy as np, shapely
from shapely.geometry import LineString,Polygon,Point
import net_width_data as M
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); STEP=2.; PARK=1.95; BY=1.6      # a parked car's strip, and the middle of a bus from it
FACE=1.25      # least pavement between kerb and house
r2=lambda v:round(float(v),2); smooth=lambda t:t*t*(3-2*t)
def gauss(a,s):
    from scipy.ndimage import gaussian_filter1d; return gaussian_filter1d(np.asarray(a,float),s/STEP,axis=0,mode='nearest')
class Ref:
    """one route: old kerbs g, new kerbs n, lane shifts, along the frozen line"""
    def __init__(r,name,rows,raw):
        r.lw=np.interp(np.arange(len(raw))*STEP,*zip(*M.BUSLANE[name])) if name in getattr(M,'BUSLANE',{}) else np.zeros(len(raw)); r.name=name; r.rows=rows; r.P=np.array([e[2][:2] for e in raw]); r.N=np.array([e[2][2:] for e in raw]); r.n=len(raw); r.S=np.arange(r.n)*STEP; r.L=LineString(r.P); r.arc=np.r_[0,np.cumsum(np.hypot(*np.diff(r.P,axis=0).T))]
        from scipy.ndimage import median_filter
        r.raw=np.array([e[:2] for e in raw],float).T; r.g=np.array([median_filter(v,15,mode='nearest') for v in r.raw]); r.mouth=r.raw>r.g+1.5
        T=[[],[],[],[],[],[]]                                      # s, left, right, a, b, middle
        k=np.zeros(r.n,bool); r.n_=r.g.copy(); r.use=np.full((2,r.n),'',dtype='U1'); r.hat=np.zeros(r.n); r.pm=np.full(r.n,np.nan); a=np.full(r.n,np.nan); b=np.full(r.n,np.nan); r.sure=np.zeros(r.n,bool)
        for s0,s1,l,q,ul,m,h,uq in rows:
            i=slice(int(math.ceil(s0/STEP)),int(s1//STEP)+1); r.n_[0,i],r.n_[1,i]=r.g[0,i] if l is None else l,r.g[1,i] if q is None else q; l,q=[float(np.mean(r.n_[j_,i])) for j_ in(0,1)]; k[i]=True; r.use[0,i],r.use[1,i]=ul,uq; r.sure[i]=True
            if m is None: a[i]=b[i]=0; continue
            if ul=='p' and uq=='p' and l+q-2*PARK<6.1: uq=r.use[1,i]=''; print('  %s %d-%d: %.1f m, too tight for two buses between two rows of parked cars: one row only'%(name,s0,s1,l+q))
            r.hat[i]=h; r.pm[i]=m; cap=max([3.7]+[c for u,v,c in getattr(M,'LANE',{}).get(name,[]) if u<=s0<=v]); f=lambda edge:min(cap,edge)
            cy=1.1 if ul=='c' else 0; wl=l-cy-(PARK if ul in tuple('pbs') and ul else 0)-(m+h/2); wr=q-(PARK if uq in tuple('pbs') and uq else float(np.interp(s0,*zip(*M.BUSLANE[name]))) if uq=='l' else 0)+(m-h/2); a[i]=m+h/2+f(wl)/2; b[i]=m-h/2-(min(4.1,wr) if uq=='k' else f(wr))/2+3.45
            if ul=='c': a[i]-=.35; b[i]-=.2 if uq=='k' else 0        # clear of the posts on the cycle lane's line
            if ul in tuple('pbs') and ul: a[i]=min(a[i][0],l-PARK-BY)
            if uq=='r': b[i]=np.interp(r.g[1][i],[5.4,7.6],[-3.,0.])      # buses and what follows them keep to the lane at the kerb
            if uq in tuple('pbs') and uq: b[i]=max(b[i][0],-(q-PARK-BY)+3.45)
        r.out=np.full(r.n,3.45)                                    # where the one lane the other way lay at the old kerb, beyond a pocket or bay
        for n_,s0,s1 in getattr(M,'OUTER',[]):
            if n_==name: i=slice(int(s0//STEP),int(s1//STEP)+1); r.out[i]=np.maximum(3.45,r.g[1][i]-1.65)
        b+=r.out-3.45; r.out=gauss(r.out,5)
        r.four=None; F=os.path.join(ROOT,'tools/survey/net_a316.json')      # two lanes each way (A316): kerbs, hatched strip and the four lanes read every 2 m, old and new places
        if name=='R68-in' and getattr(M,'A316',0) and os.path.exists(F):
            Z=np.array(json.load(open(F)),float); r.four=(Z[:,0]/STEP,Z)
            for z in Z:
                i=int(z[0]/STEP)
                if z[14]: r.n_[0,i],r.n_[1,i]=z[1],-z[2]; k[i]=True; a[i]=b[i]=0; r.sure[i]=True; r.pm[i]=z[3]; r.hat[i]=2.4*z[15]
        idx=np.where(k)[0]
        def fill(v,base,ramp,join):
            """between two measured stretches straight across, beyond them back to what was there"""
            out=np.where(np.isnan(v),base,v)
            for u,w in zip(np.r_[-1,idx],np.r_[idx,r.n]):
                if w-u<2: continue
                if u>=0 and w<r.n and (w-u)*STEP<=join: t=(np.arange(u+1,w)-u)/(w-u); out[u+1:w]=v[u]*(1-t)+v[w]*t; r.joined[u+1:w]=True; continue
                n=int(ramp/STEP)
                if u>=0:
                    for j in range(u+1,min(w,u+n)): t=smooth((j-u)/n); out[j]=v[u]*(1-t)+base[j]*t
                if w<r.n:
                    for j in range(max(u+1,w-n),w): t=smooth((w-j)/n); out[j]=out[j]*0+v[w]*(1-t)+base[j]*t
            return out
        r.joined=np.zeros(r.n,bool)
        for q in(0,1): v=np.where(k,r.n_[q],np.nan); r.n_[q]=fill(v,r.g[q],14,46)
        z=np.zeros(r.n); idx=np.where(k&~np.isin(np.arange(r.n)*STEP,[v for u in getattr(M,'LATE',{}).get(name,[]) for v in range(*u)]))[0]; k2=np.zeros(r.n,bool); k2[idx]=True; r.a=gauss(fill(np.where(k2,a,np.nan),z,30,46),5); r.b=gauss(fill(np.where(k2,b,np.nan),z,30,46),5)
        r.d=gauss((r.n_-r.g).T,2.2).T; r.d[np.abs(r.d)<.04]=0; r.on=(np.abs(r.d).max(0)>0)|(np.abs(r.a)>.02)|(np.abs(r.b)>.02)
        if r.four: i=r.four[0].astype(int); r.on[i]|=np.abs(r.four[1][:,4:8]-r.four[1][:,8:12]).max(1)>.02
        j=np.where(r.on)[0]; r.on[np.clip(j-1,0,r.n-1)]=True; r.on[np.clip(j+1,0,r.n-1)]=True
    def runs(r,kerb=False):
        on=r.on
        if kerb: on=np.abs(r.d).max(0)>.02; on=on|np.r_[on[1:],False]|np.r_[False,on[:-1]]      # only where a kerb moves: past the end of a measured stretch the old edge may be an island or the mouth of a slip road
        i=np.where(np.diff(np.r_[0,on.astype(int),0])!=0)[0]; return list(zip(i[::2],i[1::2]-1))
    def at(r,i,o): return r.P[i]+r.N[i]*np.asarray(o)[...,None]
    def clamp(r,T,B):
        """never into a house: the kerb stays FACE away from it"""
        out=[]; hold=[]
        for q,sg in((0,1),(1,-1)):
            for i in np.where(r.d[q]>.05)[0]:
                a=r.P[i]+r.N[i]*sg*(r.g[q][i]-.3); e=r.P[i]+r.N[i]*sg*(r.g[q][i]+r.d[q][i]+FACE+4); l=LineString([a,e]); c=[l.intersection(B[k]).distance(Point(a)) for k in T.query(l,'intersects')]
                if c:
                    gap=min(c)-.3-r.d[q][i]; out.append((r.name,i*2,'left' if q==0 else 'right',round(gap,2),round(r.P[i][0]),round(r.P[i][1])))
                    if gap<FACE: d0=r.d[q][i]; r.d[q][i]=max(0,d0-(FACE-gap)); hold.append((q,i*STEP,d0-r.d[q][i],gap))
        run=[]                                                     # told every time: a kerb held back by a wall means the kerb or the wall was read wrong
        for h in hold:
            if run and (h[0]!=run[-1][0] or h[1]-run[-1][1]>3*STEP): r.held(run); run=[]
            run.append(h)
        if run: r.held(run)
        r.d=gauss(r.d.T,1.6).T; r.d[np.abs(r.d)<.03]=0
        return out
    def held(r,R): print('  HELD BY A WALL %s %d-%d %s: kerb up to %.2f m short of the reading, %.2f m of footway if it were followed'%(r.name,R[0][1],R[-1][1],'left' if R[0][0]==0 else 'right',max(h[2] for h in R),min(h[3] for h in R)))
class Shift:
    def __init__(w):
        d=json.load(gzip.open(os.path.join(ROOT,'tools/net_width_ref.json.gz'))); w.R=[Ref('R68-in',M.R68,d['R68-in']),Ref('33-in',M.R33,d['33-in'])]
        w.near=shapely.union_all([LineString(r.P[a:b+1]).buffer(18) for r in w.R for a,b in r.runs() if b>a]); shapely.prepare(w.near)
    def where(w,p):
        """[(ref, index (float), offset left)] of a point"""
        o=[]; q=Point(p)
        if not w.near.contains(q): return o
        for r in w.R:
            if r.L.distance(q)>18: continue
            i=float(np.interp(r.L.project(q),r.arc,np.arange(r.n))); k=min(int(i),r.n-2); f=i-k; c=r.P[k]*(1-f)+r.P[k+1]*f; n=r.N[k]*(1-f)+r.N[k+1]*f; n=n/np.hypot(*n); v=(p[0]-c[0])*n[0]+(p[1]-c[1])*n[1]
            if r.on[k] or r.on[k+1]: o.append((r,i,v,n))
        return o
    def val(w,r,i,o,lane=True):
        g=lambda v:float(np.interp(i,np.arange(r.n),v)); gl,gr=g(r.g[0]),g(r.g[1]); dl,dr=g(r.d[0]),g(r.d[1]); a,b=(g(r.a),g(r.b)) if lane else (dl,-dr)
        pl,pr=max(3.6,1.7*dl+.7),max(3.6,1.7*dr+.7); X=[-gr-pr,-gr-.7,-gr,-min(g(r.out),gr-.3),0,gl,gl+.7,gl+pl]; Y=[0,-dr,-dr,b,a,dl,dl,0]
        if lane and r.four and r.four[0][0]<=i<=r.four[0][-1]:      # each lane from its old to its new place; the bus's line lies up to .5 m beside its lane and goes to the same place
            q=[float(np.interp(i,r.four[0],r.four[1][:,j])) for j in range(4,14)]; n,l=q[:4],q[4:8]; u=float(np.interp(i,r.four[0],np.abs(r.four[1][:,4:8]-r.four[1][:,8:12]).max(1)))>.02
            if u:
                w_=1-float(np.interp(i,r.four[0],r.four[1][:,16])); E=lambda k,line:sorted([(l[k],n[k])]+([(line,n[k]+(line-l[k])*w_)] if .02<abs(l[k]-line)<.8 else []))
                e4,e1=E(3,q[9]),E(0,q[8]); K=e4+[(l[2],n[2]),(l[1],n[1])]+e1; lo,hi=K[0][0],K[-1][0]; X=[-gr-pr,min(-gr-.7,lo-1.2),min(-gr,lo-.6)]+[p for p,_ in K]+[max(gl,hi+.6),max(gl+.7,hi+1.2),gl+pl]; Y=[0,-dr,-dr]+[v-p for p,v in K]+[dl,dl,0]; return float(np.interp(o,X,Y))
        if gr<4.2: X=[-gr-pr,-gr-.7,-gr,-gr*.6,0,gl,gl+.7,gl+pl]
        return float(np.interp(o,X,Y))
    def move(w,p):
        x,y=p
        for r,i,o,n in w.where(p): d=w.val(r,i,o); x+=n[0]*d; y+=n[1]*d
        return x,y
    def kerbs(w,p,h=None):
        for r,i,o,n in w.where(p):
            g=lambda v:float(np.interp(i,np.arange(r.n),v))
            if -g(r.g[1])-.6<o<g(r.g[0])+.6 and (h is None or abs(math.cos(h)*n[0]+math.sin(h)*n[1])<.35): return r,i,o,n,(g(r.g[0]),g(r.g[1])),(g(r.g[0])+g(r.d[0]),g(r.g[1])+g(r.d[1]))
def apply(W):
    """links and carriageway of World"""
    from net_common import xy,dm,width
    for q in getattr(M,'FILL',[]): W.spoly.append(Polygon(q)); W.sgrade.append(0); W.sband.append(0)
    w=W.wd=Shift(); W.buildings(); W.tight=[c for r in w.R for c in r.clamp(W.btree,W._b)]; moved={}; ids=set(); W.bands=[]; keep=[]; run=[]
    for r in w.R:
        for a,b in r.runs(True):
            if b-a<2: continue
            i=np.arange(a,b+1); new=Polygon(np.r_[r.P[i]+r.N[i]*(r.g[0]+r.d[0])[i,None],(r.P[i]-r.N[i]*(r.g[1]+r.d[1])[i,None])[::-1]]).buffer(0); old=Polygon(np.r_[r.P[i]+r.N[i]*(r.g[0]+1.2)[i,None],(r.P[i]-r.N[i]*(r.g[1]+1.2)[i,None])[::-1]]).buffer(0); run.append((r,a,b,new,old))
        seen=set()
        for s,k in W.routes[r.name]['links']:
            k=abs(k)
            if k in seen: continue
            seen.add(k); l=W.links[k]; g=LineString(xy(l[4])).segmentize(4.); c=np.array(g.coords); out=[]; wd=[]; hit=False
            for p in c:
                q=[z for z in w.where(p) if z[0] is r]
                if not q: out.append(p); continue
                _,i,o,n=q[0]; f=lambda v:float(np.interp(i,np.arange(r.n),v)); gl,gr,dl,dr=f(r.g[0]),f(r.g[1]),f(r.d[0]),f(r.d[1])
                if abs(o-(gl-gr)/2)>1.3 or abs(dl)+abs(dr)<.02: out.append(p); continue      # not the middle of this road: one-way halves keep their line
                hit=True; out.append(p+n*(dl-dr)/2); wd.append(gl+gr+dl+dr)
            if not hit: continue
            t=l[3]; ids.add(k)
            if len(wd)>len(c)*.5 and abs(np.median(wd)-width(W.tags[t]))>.3: t=len(W.tags); W.tags.append({**W.tags[l[3]],'width':str(round(float(np.median(wd)),1)),**({} if W.tags[l[3]].get('lanes') else {'lanes':'2'})})
            W.links[k]=[*l[:3],t,[dm(v) for p in out for v in p],*l[5:]]; moved[l[1]],moved[l[2]]=out[0],out[-1]
    for i,l in list(W.links.items()):
        if i in ids or not(l[1] in moved or l[2] in moved): continue
        a=xy(l[4]).copy(); a[0]=moved.get(l[1],a[0]); a[-1]=moved.get(l[2],a[-1]); W.links[i]=[*l[:4],[dm(v) for c in a for v in c],*l[5:]]; keep.append(LineString(a).buffer(width(W.tags[l[3]])/2,quad_segs=4))
    KT=shapely.STRtree(keep) if keep else None
    for r,a,b,new,old in run:
        cut=old.difference(new)
        k=[keep[j] for j in KT.query(cut)] if KT else []
        if k: cut=cut.difference(shapely.union_all(k))
        if not cut.is_empty:
            for j,g in enumerate(W.spoly):
                if W.sgrade[j]==0 and g.intersects(cut): W.spoly[j]=g.difference(cut)
        W.spoly.append(new); W.sgrade.append(0); W.sband.append(0); W.bands.append(new)
    for q in getattr(M,'FIRM',[]): W.spoly.append(Polygon(q)); W.sgrade.append(0); W.sband.append(0)      # corners read by hand: laid after the cuts, so no reading of the straight takes them away
def middle(W,C):
    """how far the painted middle lies from the link's line at points C (+ left of the inbound line), with the normal there: for the centre dashes"""
    o=[]
    for p in np.asarray(C,float).reshape(-1,2):
        q=[z for z in W.wd.where(p)]; v=(0,0)
        for r,i,of,n in q:
            k=int(round(i))
            if r.on[k] and r.sure[k] and not np.isnan(r.pm[k]): d=r.pm[k]-(r.g[0][k]+r.d[0][k]-r.g[1][k]-r.d[1][k])/2; v=(n[0]*d,n[1]*d) if abs(of-(r.g[0][k]+r.d[0][k]-r.g[1][k]-r.d[1][k])/2)<1.2 else v
        o.append(v)
    return np.array(o)
def main():
    from net_common import World,load,save,xy,dm
    import net_drives as ND
    W=World(); w=W.wd; H=lambda *k:(math.sin(sum((i+1)*float(v)*12.9898 for i,v in enumerate(k)))*43758.5453)%1
    D=load('game/data/drives.json.gz'); fs=sorted(glob.glob(os.path.join(ROOT,'game/data/net/t_*.json.gz'))); T={f:json.load(gzip.open(f)) for f in fs}; ix=load('game/data/net/index.json.gz')
    if ix.get('widths'): raise SystemExit('this net has it already')
    ix['widths']=1; mv=lambda x,y:tuple(map(r2,w.move((x,y)))); cnt=dict.fromkeys(('lanes','stops','posts','crossings','cars'),0); dirty=set()
    def warp(P,extra=None,step=5.):
        """a line moved, and the function from old to new lengths; None if it lies clear"""
        g=LineString(P)
        if not g.intersects(w.near): return None
        q=np.array(g.segmentize(step).coords); u=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]; n=np.array([w.move(p) if extra is None else extra(p,s) for p,s in zip(q,u)])
        D=n-q; h=np.gradient(u); W_=np.clip(np.minimum(u,u[-1]-u)/10,0,1) if extra is None else np.ones(len(u))      # sideways steps drawn out to a gentle change of line; a lane keeps its ends
        for _ in range(3 if len(q)>6 else 0):
            steep=np.r_[np.hypot(*np.diff(D,axis=0).T)/np.maximum(.3,np.diff(u)),0]>.12
            if not steep.any(): break
            m=np.zeros(len(q))
            for z in u[steep]: m=np.maximum(m,np.clip(2-np.abs(u-z)/9,0,1))
            U=np.arange(0,u[-1]+1,1.); G_=np.stack([np.interp(u,U,gauss(np.interp(U,u,D[:,j]),6)) for j in(0,1)],1); m=(m*W_)[:,None]; D=D*(1-m)+G_*m
        n=q+D
        if np.abs(n-q).max()<.02: return None
        m=np.abs(n-q).max(1)>.005; k=np.zeros(len(q),bool); orig={(round(p[0],3),round(p[1],3)) for p in P}
        for j,p in enumerate(q): k[j]=m[max(0,j-1):j+2].any() or (round(p[0],3),round(p[1],3)) in orig
        v=np.r_[0,np.cumsum(np.hypot(*np.diff(n,axis=0).T))]; n=n[k]; return n,lambda s:float(np.interp(s,u,v))
    # ---- a lane that is gone hands on what it had
    LN={l[0]:(f,l) for f,t in T.items() for l in t['lanes']}; DR=M.DROP
    for a,b in DR.items():
        (fa,la),(fb,lb)=LN[a],LN[b]; have={q[0] for q in lb[9] or []}|set(DR); lb[9]=(lb[9] or [])+[q for q in la[9] or [] if q[0] not in have]; lb[12]=(lb[12] or [])+la[12] if la[12] else lb[12]; lb[6]=lb[7]=-1; T[fa]['lanes'].remove(la); dirty|={fa,fb}
    for f,l in LN.values():
        if any(q[0] in DR for q in l[9] or []):
            got={q[0] for q in l[9]}; o=[q for q in l[9] if q[0] not in DR]
            for q in l[9]:
                if q[0] in DR and DR[q[0]] not in got and all(e[0]!=DR[q[0]] for e in o): o.append([DR[q[0]],*q[1:4]])
            l[9]=o; dirty.add(f)
    one=next(r for r in w.R if r.name=='33-in'); one.c=gauss(np.where(one.S<M.ONE[0]-22,-9.,np.interp(one.g[1],[6.3,8.],[-4.1,-3.35])),4)
    # ---- lanes
    for f,t in T.items():
        for l in t['lanes']:
            P=np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10; e=warp(P)
            for q in l[9] or []:
                if len(q)>4 and q[4]:
                    c=np.cumsum(np.array(q[4],float).reshape(-1,2),axis=0)/100; n=np.array([w.move(p) for p in c])
                    if np.abs(n-c).max()>.01: z=np.round(n*100).astype(int); q[4]=[int(v) for v in np.r_[z[:1],np.diff(z,axis=0)].ravel()]; dirty.add(f)
            if not e: continue
            n,s=e; z=np.round(n*10).astype(int); z=z[np.r_[True,np.any(np.diff(z,axis=0)!=0,axis=1)]]; l[8]=[int(v) for v in np.r_[z[:1],np.diff(z,axis=0)].ravel()]; cnt['lanes']+=1; dirty.add(f)
            if l[10]: l[10]=[[a,b,dm(s(c/10))] for a,b,c in l[10]]
            if l[11]: l[11]=[[a,dm(s(c/10))] for a,c in l[11]]
            if l[12]: l[12]=[[a,dm(s(c/10))] for a,c in l[12]]
    # ---- bus lines: with the lanes, and in to the kerb at the stops
    for id,d in D.items():
        P=xy(d['line']); st=np.array([a[0]/10 for a in ix['routes'][id]['stops']]); G=LineString(P)
        def path(p,s):
            z=w.where(p)
            if not z: return p
            a=G.interpolate(max(0,s-2)); b=G.interpolate(min(G.length,s+2)); x,y=p; e=st-s; k=0.
            for v in e: k=max(k,smooth(min(1,max(0,(40-v)/24))) if v>=0 else smooth(min(1,max(0,(28+v)/22))))
            for r,i,o,n in z:
                g=lambda v:float(np.interp(i,np.arange(r.n),v)); c=(b.y-a.y)*n[0]*-1+(b.x-a.x)*n[1]; left=c>0; inside=-g(r.g[1])<o<g(r.g[0]); o2=max(o,g(r.c)) if r is one and not left and i*STEP<M.ONE[1]+10 and o>-9 else o; base=o2-o+w.val(r,i,o2); pull=(g(r.d[0]) if left else -g(r.d[1])) if inside and abs(c)>3 else base
                q=base*(1-k)+pull*k
                if inside and abs(c)>3:                              # tyres stay off the new kerb
                    l_,r_=g(r.g[0])+g(r.d[0])-1.5,-(g(r.g[1])+g(r.d[1])-1.5); u=o+q; e_=max(0,(o-g(r.g[0])+1.5)) if left else max(0,-(o+g(r.g[1])-1.5)); q=(min(u,l_+min(.25,e_)) if left else max(u,r_-min(.25,e_)))-o
                x+=n[0]*q; y+=n[1]*q
            return x,y
        e=warp(P,path,2.5)
        if not e: continue
        n,s=e; t=lambda x:dm(s(x/10)); d['line']=[dm(v) for p in n for v in p]; d['stops']=[t(x) for x in d['stops']]; d['limit']=[[t(x),v] for x,v in d['limit']]; r=ix['routes'][id]; print('line of',id,'longer by %.1f m'%(s(1e9)-G.length))
        for k in('stops','sig','cross'):
            for x in r[k]: x[0]=t(x[0])
    # ---- index
    for p in ix['poles']:
        o=list(p); 
        for k in(3,6,8): p[k:k+2]=mv(*p[k:k+2])
        cnt['stops']+=o!=p
    for c in ix['crossings']:
        z=w.kerbs(c[:2],c[2])
        if z and abs(c[4]-sum(z[4]))<1.6: r,i,o,n,g,k=z; q=np.array(c[:2])+n*((k[0]-k[1])/2-o); cnt['crossings']+=1; c[0],c[1],c[4]=r2(q[0]),r2(q[1]),round(k[0]+k[1],1)
        else: c[:2]=mv(*c[:2])
    for S in ix['signals']:
        S[1:3]=mv(*S[1:3])
        for h in S[8]: h[:2]=mv(*h[:2])
        for q in S[9]:
            f=np.array([-math.sin(q[2]),math.cos(q[2])])*q[4]/2; a,b=np.array(w.move(np.array(q[:2])+f*.98)),np.array(w.move(np.array(q[:2])-f*.98)); L=np.hypot(*(a-b))/.98
            if abs(L-q[4])>.05 or np.hypot(*((a+b)/2-q[:2]))>.02: q[0],q[1],q[4]=r2((a+b)[0]/2),r2((a+b)[1]/2),round(float(L),1)
    # ---- flags of the stops clear of the bodies, as nature_swept.py measures them
    SW=[]
    for d in D.values():
        _,Q,h=ND.swept(d['line']); k=np.abs(np.gradient(np.unwrap(h))); k=np.max([np.roll(k,i) for i in range(-6,7)],0); e=1.275+.5+np.minimum(.7,9*k); c,z=np.cos(h),np.sin(h)
        q=[(-5.4,1.775),(0,1.775),(5.,e),(5.9,np.maximum(e,1.855))]; SW+=list(shapely.polygons(np.stack([np.stack([Q[:,0]+c*u-z*v,Q[:,1]+z*u+c*v],1) for u,v in q+[(u,-v) for u,v in q[::-1]]],1)))
    ST=shapely.STRtree(SW); m_=0
    for p in ix['poles']:
        o=np.array([-math.sin(p[5]),math.cos(p[5])]); f=np.array(p[6:8]); f0=f.copy()
        if not len(ST.query(Point(f).buffer(.08),'intersects')): continue
        o=o if (f-np.array(p[3:5]))@o>=0 else -o
        for t in np.arange(.05,1.6,.05):
            for u in(o,-o):
                if len(ST.query(Point(f0+u*t).buffer(.08),'intersects'))==0: break
            else: continue
            p[6],p[7]=r2((f0+u*t)[0]),r2((f0+u*t)[1]); m_+=1; print('flag',p[1],p[2],'%.2f m back'%t); break
        else: print('!! flag',p[1],p[2],'stays in the way')
    # ---- things, parked cars
    drv=[]
    for f,t in T.items():
        for cx,cy,L in t['furn']:
            for a in L:
                z=mv(a[1],a[2])
                if abs(z[0]-a[1])+abs(z[1]-a[2])>.02: a[1],a[2]=z; cnt['posts']+=1; dirty.add(f)
        for cx,cy,L in t['park']:
            for a in L:
                if a[3]==2: drv.append((a[0]/10,a[1]/10)); continue
                z=w.move((a[0]/10,a[1]/10)); z=[dm(z[0]),dm(z[1])]
                if z!=a[:2]: a[:2]=z; dirty.add(f)
    BUS=[LineString(xy(d['line'])) for d in D.values()]; BT=shapely.STRtree([shapely.ops.substring(g,s,min(g.length,s+30)).buffer(1.28+.28,cap_style='flat') for g in BUS for s in range(0,int(g.length),30)]); DT=shapely.STRtree([Point(p) for p in drv]); CR=[(c[0],c[1],c[2],c[3],c[4]) for c in ix['crossings']]; SL=np.array([q[:2] for S in ix['signals'] for q in S[9]]); PO=[(p[3],p[4],p[5]) for p in ix['poles']]; new={}
    for r in w.R:
        for q,sg in((0,1),(1,-1)):
            i=0
            while i<r.n:
                if r.use[q][i] not in tuple('pb') or not r.use[q][i]: i+=1; continue
                j=i
                while j+1<r.n and r.use[q][j+1]==r.use[q][i]: j+=1
                s=i*STEP+3.2; u=r.use[q][i]; full=.88 if u=='b' else .74
                while s<j*STEP-2.6:
                    k=int(round(s/STEP)); Ln=[4.2,4.5,4.4,4.8,4.3,5.2][int(H(s,q)*6)]; o=sg*(r.g[q][k]+r.d[q][k]-1.02); c=r.P[k]+r.N[k]*o; h=math.atan2(-r.N[k][0],r.N[k][1])+(0 if sg>0 else math.pi); s+=Ln+1.1+H(s,q,3)*.7; pt=Point(c)
                    lo,hi=max(0,k-4),k+5
                    if r.mouth[q][lo:hi].any() or u=='p' and r.use[1-q][k]=='p' and (s+3)%52<15 or H(s,q,5)>full or BT.query(pt.buffer(.9),'intersects').size or len(SL) and np.hypot(*(SL-c).T).min()<9: continue
                    if any(abs((c[0]-x)*math.cos(e)+(c[1]-y)*math.sin(e))<(19+wd/2) and abs(-(c[0]-x)*math.sin(e)+(c[1]-y)*math.cos(e))<ln/2+1 for x,y,e,wd,ln in CR) or any(-26<(c[0]-x)*math.cos(e)+(c[1]-y)*math.sin(e)<9 and abs(-(c[0]-x)*math.sin(e)+(c[1]-y)*math.cos(e))<3.5 for x,y,e in PO): continue
                    if any(abs(-(drv[m][0]-c[0])*r.N[k][1]+(drv[m][1]-c[1])*r.N[k][0])<Ln/2+1.2 for m in DT.query(pt.buffer(9))): continue
                    new.setdefault((int(c[0]//250),int(c[1]//250)),[]).append([dm(c[0]),dm(c[1]),round(math.remainder(h+(math.pi if H(s,q,7)<.12 else 0)+(H(s,q,9)-.5)*.03,2*math.pi),2),1 if u=='b' else 0,dm(Ln)]); cnt['cars']+=1
                i=j+1
    for f,t in T.items():
        for cx,cy,L in t['park']:
            if (cx,cy) in new: L+=new.pop((cx,cy)); dirty.add(f)
    for (cx,cy),L in list(new.items()):
        f=os.path.join(ROOT,'game/data/net/t_%d_%d.json.gz'%(cx*250//1000,cy*250//1000))
        if f in T: T[f]['park'].append([cx,cy,L]); dirty.add(f); new.pop((cx,cy))
    print('no tile for cars in',list(new)); print(cnt)
    save('game/data/drives.json.gz',D); save('game/data/net/index.json.gz',ix)
    for f in dirty: save(os.path.relpath(f,ROOT),T[f])
    cells=sorted({(int(x//250),int(y//250)) for r in w.R for a,b in r.runs() for i in range(a,b+1) for x,y in [r.P[i]+r.N[i]*o for o in(-12,0,12)]}); print('cells',' '.join('%d_%d'%c for c in cells))
if __name__=='__main__':
    if sys.argv[1:]==['list']:
        from net_common import World
        W=World(); c=W.tight; near=[q for q in c if q[3]<1.8]; last=None
        for q in near:
            if last and q[0]==last[0] and q[2]==last[2] and q[1]-last[1]<=8: last=q; continue
            print(*q); last=q
        print(len(near),'of',len(c),'points with a house within reach have under 1.8 m of pavement')
    else: main()

"""Paves the ground behind the footway in cells that are baked already: slabs in front of shops and Richmond Station, tarmac and concrete at petrol stations.
Only triangles inside those outlines change; kerbs, footways, carriageways, markings, water and shading textures are carried over as they are.
Run it after every ground_bake.py: a cell baked anew has lost this paving. Outlines: tools/survey/ground_shops.json.gz (from ground_shops.py), ground_corners.json.gz (splayed corners, shops survey) and ground_forecourts.json.gz (petrol stations and their canopies, OpenStreetMap).
usage: python3 tools/ground_patch.py FROM TO [cells]   (two folders of cells; every cell is written, unchanged ones byte for byte)
       then python3 tools/ground_patch_check.py FROM TO"""
import sys,os,gzip,json,struct,math,shutil,collections,numpy as np,shapely
from shapely.geometry import Polygon,box,Point
from shapely import STRtree
import ground_bake as G
Q,CELL=G.Q,G.CELL; H='<11I2f'
YARD=(G.BRICK,G.GRAVEL,G.LAWN,G.ROUGH,G.SOIL,G.CONC)
def u8(b,o,n): return np.frombuffer(b,'u1',n,o)
def read(b):
    h=struct.unpack(H,b[:52]); nv,nl,nk,nb,nw,nwi,nd,ndi,web=h[1:10]; o=52
    pl=lambda n,o:u8(b,o,n).astype(int)|u8(b,o+n,n).astype(int)<<8
    def d16(n,o): q=pl(n,o); return (np.cumsum((q>>1)^-(q&1))+32768)%65536-32768
    def hw(n,o):
        r=[];m=0
        for x in pl(n,o).tolist(): r.append(m-x); m+=x==0
        return np.array(r,int)
    x,y=d16(nv,o),d16(nv,o+2*nv); o+=4*nv; at=[u8(b,o+k*nv,nv).astype(int) for k in range(4)]; o+=4*nv
    li=hw(nl,o); o+=2*nl; ki=d16(nk,o)%65536; o+=2*nk; bi=d16(nb,o)%65536; o+=2*nb; r=len(b)-web-250000
    return h,np.c_[x,y,at[0],at[1],at[2],at[3]],li.reshape(-1,3),ki,bi,b[o:r],u8(b,r,250000).copy(),b[r+250000:]
def write(h,V,T,ki,bi,mid,ras,web):
    h=list(h); h[1],h[2],h[3],h[4]=len(V),T.size,len(ki),len(bi); u1=lambda a:a.astype('u1').tobytes()
    return b''.join([struct.pack(H,*h),G.d16(V[:,0]),G.d16(V[:,1]),*[u1(V[:,k]) for k in(2,3,4,5)],G.hw(T.ravel()),G.d16(ki),G.d16(bi),mid,ras.tobytes(),web])
def wanted():
    rd=lambda n:json.load(gzip.open(os.path.join(G.ROOT,'tools/survey',n))); L=[(G.FLAGS,Polygon(q).buffer(0),a,'corner') for a,q in rd('ground_corners.json.gz')]         # splayed corners and set-back shopfronts; anything below wins over them
    for g,c in rd('ground_forecourts.json.gz'): L+=[(G.TARMAC,Polygon(g).buffer(0),0.,'petrol')]+[(G.CONC,Polygon(q).buffer(0),0.,'petrol') for q in c]
    for x0,y0,x1,y1,nx,ny,k in rd('ground_shops.json.gz')['shops']:
        l=math.hypot(x1-x0,y1-y0)+1e-9; u=np.array([x1-x0,y1-y0])/l*.3; a,b,n=np.array([x0,y0])-u,np.array([x1,y1])+u,np.array([nx,ny])
        L.append((G.FLAGS,Polygon([a-n*.4,b-n*.4,b+n*(k+.3),a+n*(k+.3)]).buffer(0),math.atan2(y1-y0,x1-x0),'shop')); L.append((G.FLAGS,Polygon([a-n*.2,b-n*.2,b+n*1.4,a+n*1.4]).buffer(0),math.atan2(y1-y0,x1-x0),'glass'))      # right at the glass, whatever older outline of the house lies there
    L.append((G.FLAGS,Polygon([(1948.5,3675.5),(1966.5,3675.5),(1968,3685),(1973,3696),(1983,3716),(1977,3728),(1988,3735),(2003,3754),(1994,3757),(1980,3740),(1968,3722),(1958,3706),(1950,3692)]),1.17,'station'))
    import ground_places as GP; Z=shapely.union_all([p for _,p in GP.along([e for e in GP.FOOT if e[4]=='MIXED'],30)]); L=[(G.MIXED if k==G.FLAGS and g.centroid.within(Z) else k,g,a,w) for k,g,a,w in L]      # the paving of King Street goes on up to the shopfronts
    return L
import ground_places as _GP; BEDS=shapely.union_all([Polygon(o).buffer(0) for k,_,_,o in _GP.OVER if k=='SOIL'])
def cell(b,cx,cy,W,B):
    x0,y0=cx*CELL+125,cy*CELL+125; h,V,T,ki,bi,mid,ras,web=read(b); P=V[:,:2]/Q; K=V[T[:,0]]
    yard=np.isin(K[:,2],YARD)|((K[:,2]==G.TARMAC)&(K[:,4]==0)&(K[:,5]==128)); tp=shapely.polygons(P[T]); mv=lambda g:shapely.transform(g,lambda a:a-[x0,y0])
    R=[]; done=Polygon()
    CB=box(-125,-125,125,125); deck=None; W2=[]
    for k,g,a,why in W:                                      # petrol stations: tarmac right up to the footway, no ragged strip of lawn in between
        if why=='petrol' and k==G.TARMAC:
            if deck is None: deck=shapely.union_all(tp[~yard],grid_size=1/Q)
            m=mv(g); g=shapely.transform(shapely.union_all([m,shapely.convex_hull(shapely.union_all([m,deck.intersection(m.buffer(4.5))])).intersection(m.buffer(6))]),lambda z:z+[x0,y0]).difference(BEDS)      # planted ground laid by hand stays
        W2.append((k,g,a,why))
    W=W2
    for k,g,a,why in reversed(W):                            # the last one wins
        q=(mv(g) if why=='glass' or B.is_empty else mv(g).difference(mv(B))).intersection(CB).difference(done); why=why.replace('glass','shop')
        if q.area>.05: R.append((k,q,int(round(a%math.pi/math.pi*64))%64,why)); done=done.union(q.buffer(.001))
    if not R: return None
    tr=STRtree(tp); hit=np.unique(tr.query(done,predicate='intersects')); hit=hit[yard[hit]]
    if not len(hit): return None
    Y=shapely.union_all(tp[hit],grid_size=1/Q); R=[(k,p,a,w) for k,q,a,w in R for g in G.polys(q) for p in G.polys(shapely.intersection(g,Y,grid_size=1/Q)) if p.area>.15]
    if not R: return None
    U=shapely.union_all([r[1] for r in R]); left=Y.difference(U,grid_size=1/Q).intersection(U.buffer(1.2)); left=left if B.is_empty else left.difference(mv(B).buffer(.02)); near=STRtree([r[1] for r in R])
    for p in G.polys(shapely.set_precision(left.difference(Y.difference(U).buffer(-.55).buffer(.62)),1/Q)):      # narrow remnants between new and old paving go with them
        if p.area>.02 and p.distance(U)<.02: r=R[near.nearest(p)]; R.append((r[0],p,r[2],r[3]))
    U=shapely.union_all([r[1] for r in R]); aff=np.unique(tr.query(U.buffer(.01),predicate='intersects')); at=STRtree(tp[aff])
    N=shapely.union_all([p.boundary for p in tp[aff]]+[shapely.intersection(r[1].boundary,shapely.union_all(tp[aff]).buffer(.004)) for r in R],grid_size=1/Q)
    F=[f for f in shapely.get_parts(shapely.polygonize([N])) if f.area>1e-5]; out=[]; area=collections.Counter(); chg=[]
    rt=STRtree([r[1] for r in R])
    for f in F:
        c=shapely.point_on_surface(f); o=at.query(c,predicate='intersects')
        if not len(o): continue                               # a hole between the triangles taken out
        t=T[aff[o[0]]]; k,ang,ti=(int(v) for v in(V[t[0],2],V[t[0],4],V[t[0],5])); A=P[t]; M=np.linalg.inv(np.c_[A,np.ones(3)].T); w=[i for i in rt.query(c,predicate='intersects')]
        if w and yard[aff[o[0]]]:
            z=R[w[0]]
            if k!=z[0]: area[(z[3],k,z[0])]+=f.area; chg.append((z[0],f)); k,ang,ti=z[0],z[2],128
        for q in shapely.get_parts(shapely.constrained_delaunay_triangles(f)):
            g=np.round(np.array(q.exterior.coords)[:3]*Q).astype(int); d=(g[1,0]-g[0,0])*(g[2,1]-g[0,1])-(g[1,1]-g[0,1])*(g[2,0]-g[0,0])
            if d==0: continue
            if d<0: g=g[::-1]
            for a in g:
                up=V[t,3]@np.clip(M@[a[0]/Q,a[1]/Q,1],0,1); out.append((int(a[0]),int(a[1]),k,int(round(min(12,up))),ang,ti))
    if sum(f.area for _,f in chg)<1: return None
    keep=np.ones(len(T),bool); keep[aff]=False; S=[tuple(v) for v in V[T[keep]].reshape(-1,6).tolist()]+out; I={}; ix=[I.setdefault(v,len(I)) for v in S]
    NV=np.array(list(I),int); tv=[tuple(v) for v in V.tolist()]; NT=np.array(ix).reshape(-1,3); ED={(S[i],S[i-2 if i%3==2 else i+1]) for i in range(len(S))}; OE=[(S[i],S[i-2 if i%3==2 else i+1]) for i in range(3*int(keep.sum()),len(S))]
    OE=[(np.array(a[:2]),np.array(c[:2]),a,c) for a,c in OE if a[2]>G.SERVICE]; miss=[0,0]
    def faces(r):                                             # kerb faces keep their place; where the land behind has another kind or another corner now, they hang on that
        o=[]
        for i in range(0,len(r),2):
            a,c=tv[r[i]],tv[r[i+1]]
            if (a,c) in ED: o+=[I[a],I[c]]; continue
            u=np.array(a[:2]),np.array(c[:2]); d=u[1]-u[0]; l=np.hypot(*d); d=d/l; z=[]
            for p,q,v,w in OE:
                f=[(x-u[0])@d for x in(p,q)]; g=[abs((x-u[0])[0]*d[1]-(x-u[0])[1]*d[0]) for x in(p,q)]
                if max(g)<2 and f[0]>-2 and f[1]<l+2 and f[1]>f[0]: z.append((f[0],v,w,f[1]-f[0]))
            if abs(sum(x[3] for x in z)-l)>3: print('  short',cx,cy,a,c,[(x[1],x[2]) for x in z])
            miss[0]+=1; miss[1]+=abs(sum(x[3] for x in z)-l)
            for x in sorted(z): o+=[I[x[1]],I[x[2]]]
        return np.array(o,int)
    ki,bi=faces(ki),faces(bi); area['faces moved']=miss[0]; area['faces short']=miss[1]/Q
    assert len(NV)<65536
    e=lambda V,T:collections.Counter(tuple(sorted((tuple(V[t[j],:2]),tuple(V[t[(j+1)%3],:2])))) for t in T.tolist() for j in range(3))
    once=lambda c:sum(math.dist(a,b)/Q for(a,b),n in c.items() if n==1)
    area['open']=once(e(NV,NT))-once(e(V,T)); ta=lambda V,T:shapely.area(shapely.polygons(V[T][:,:,:2]/Q)).sum(); area['size']=ta(NV,NT)-ta(V,T)
    RA=ras.reshape(500,500)
    for k,f in chg:
        a,c,d,g=f.bounds; i=np.arange(max(0,int((a+125)*2)),min(500,int((d+125)*2)+1)); j=np.arange(max(0,int((c+125)*2)),min(500,int((g+125)*2)+1))
        if not len(i) or not len(j): continue
        X,YY=np.meshgrid((i+.5)/2-125,(j+.5)/2-125); m=shapely.contains_xy(f,X,YY); s=RA[j[0]:j[-1]+1,i[0]:i[-1]+1]; s[m&np.isin(s,YARD+(G.TARMAC,))]=k
    near=U.buffer(.7); shapely.prepare(near); j,i=np.nonzero(np.isin(RA,YARD)); X=np.c_[(i+.5)/2-125,(j+.5)/2-125]; m=shapely.contains_xy(near,X[:,0],X[:,1]); i,j,X=i[m],j[m],X[m]      # the raster was drawn a little fat: beside the new paving it follows the triangles
    if len(i):
        a,t=STRtree(shapely.polygons(NV[NT][:,:,:2]/Q)).query(shapely.points(X),predicate='intersects'); RA[j[a],i[a]]=NV[NT[t,0],2]
    RA[RA==G.MIXED]=G.TOWN
    return write(h,NV,NT,ki,bi,mid,ras,web),area
if __name__=='__main__':
    A,Z=sys.argv[1:3]; os.makedirs(Z,exist_ok=True); s=G.Bake(); W=wanted(); wt=STRtree([w[1].buffer(6) if w[3]=='petrol' else w[1] for w in W]); n=0; tot=collections.Counter(); only=sys.argv[3:]
    for f in sorted(os.listdir(A)):
        shutil.copyfile(os.path.join(A,f),os.path.join(Z,f))
        if not f.endswith('.bin.gz') or(only and f[:-7] not in only): continue
        cx,cy=map(int,f[:-7].split('_')); C=box(cx*CELL,cy*CELL,cx*CELL+CELL,cy*CELL+CELL); w=[W[i] for i in sorted(wt.query(C,predicate='intersects'))]
        if not w: continue
        bs=[s.B[i] for i in s.bt.query(C)]; r=cell(gzip.open(os.path.join(A,f)).read(),cx,cy,w,shapely.union_all(bs) if bs else Polygon())
        if r is None: continue
        with gzip.GzipFile(os.path.join(Z,f),'wb',9,mtime=0) as o: o.write(r[0])
        n+=1; tot.update(r[1]); print(f[:-7],' '.join('%s:%d>%d=%.0f'%(*k,v) if isinstance(k,tuple) else '%s=%.3f'%(k,v) for k,v in r[1].items()),flush=True)
    print(n,'cells',{str(k):round(v,1) for k,v in tot.items()})

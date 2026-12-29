"""Checks the baked drive lines exactly (polygons, no raster): swept body against carriageway + patches, curvature, stops, limits."""
from net_drives import *
W=World(); junctions(W); D=load('game/data/drives.json.gz'); raw=W.stree; n0=len(W.spoly)
P=[Polygon(xy(p)).buffer(0) for p in load('game/data/net/patch.json.gz')]; PT=STRtree(P); tot=0
for id,r in D.items():
    S,Q,h=swept(r['line']); L=LineString(Q); worst=0; out=0; area=0; rawout=0
    for i in range(0,len(S),30):
        u=shapely.union_all(S[i:i+31]); b=u.bounds; z=u.difference(road(W,b)); rawout+=z.area; pp=[P[k] for k in PT.query(box(*b))]
        if pp: z=z.difference(shapely.union_all(pp))
        z=z.buffer(-.02); area+=z.area
        if z.area>.01: out+=1; worst=max(worst,z.area)
    hd=np.unwrap(head(Q)); k=np.abs(np.gradient(hd)); t=[(int(i),round(1/k[i],1)) for i in np.where(k>1/8)[0]]; sl=np.abs(np.diff(hd-h)).max()
    st=[s/10 for s in r['stops']]; mono=all(a<b for a,b in zip(st,st[1:])); art=np.abs(np.angle(np.exp(1j*(hd-h)))).max(); tot+=L.length
    print(f"{id:8s}{L.length/1000:6.2f} km  outside road {rawout:6.1f} m2, outside road+patches {area:5.2f} m2 in {out}; min radius {1/k.max():.1f} m{' tight '+str(t[:6]) if t else ''}; stops in order {mono}, first {st[0]:.0f}, last {L.length-st[-1]:.0f} m before end; limits {len(r['limit'])}")
print('km',round(tot/1000,1))
# ---- furniture, parking, stops, signals
ix=load('game/data/net/index.json.gz'); F=[];K=[]
for t in ix['tiles']:
    q=load(f'game/data/net/t_{t}.json.gz'); F+=[o for c in q['furn'] for o in c[2]]; K+=[o for c in q['park'] for o in c[2]]
W.buildings(); rt=STRtree(W.spoly+P); pts=shapely.points([[o[1],o[2]] for o in F]); a,b=rt.query(pts,'intersects'); onroad=collections.Counter(F[i][0] for i in set(a.tolist())); a,b=W.btree.query(pts,'intersects'); inb=collections.Counter(F[i][0] for i in set(a.tolist()))
wa=[]
for p in ix['poles']:
    x,y,h,_,_,wx,wy,L,wd=p[3:12]; c,s=math.cos(h),math.sin(h); wa.append(Polygon([(wx+c*u*L/2-s*v*wd/2,wy+s*u*L/2+c*v*wd/2) for u,v in((1,1),(1,-1),(-1,-1),(-1,1))]))
a,b=STRtree(wa).query(pts,'intersects'); inw=collections.Counter(F[i][0] for i in set(a.tolist())); print('furniture',len(F),'on carriageway',dict(onroad),'in buildings',dict(inb),'in waiting areas',dict(inw))
a,b=rt.query(np.array(wa),'intersects'); print('waiting areas',len(wa),'touching carriageway',len(set(a.tolist())),'touching buildings',len(set(W.btree.query(np.array(wa),'intersects')[0].tolist())))
cars=[]
for x,y,h,k,L in K:
    c,s=math.cos(h)*L/20,math.sin(h)*L/20; cars.append(LineString([(x/10-c,y/10-s),(x/10+c,y/10+s)]).buffer(.9,cap_style='flat'))
cars=np.array(cars); T=STRtree(cars); hit=set(); near=set()
for id,r in D.items():
    S,_,_=swept(r['line']); hit|=set(T.query(S,'intersects')[1].tolist()); S,_,_=swept(r['line'],.5); near|=set(T.query(S,'intersects')[1].tolist())
a,b=T.query(cars,'intersects'); dup=sum(1 for i,j in zip(a,b) if i<j and cars[i].intersection(cars[j]).area>.2); d=np.array([o[3]==2 for o in K]); a,_=rt.query(cars[d],'intersects')
print('parked',len(K),'hit by a bus',len(hit),'within 0.5 m',len(near),'overlapping pairs',dup,'drive cars touching road',len(set(a.tolist())),'in buildings',len(set(W.btree.query(cars,'intersects')[0].tolist())))
hp=shapely.points([[h[0],h[1]] for S in ix['signals'] for h in S[8]]); print('signal posts',len(hp),'on carriageway',len(set(rt.query(hp,'intersects')[0].tolist())))
lm=np.array([[o[1],o[2]] for o in F if o[0]=='lamp']); from scipy.spatial import cKDTree; dd=cKDTree(lm).query(lm,2)[0][:,1]; print('lamps',len(lm),'nearest neighbour 5/50/95%',np.percentile(dd,[5,50,95]).round(1))
sz=sum(os.path.getsize(os.path.join(ROOT,'game/data/net',f)) for f in os.listdir(os.path.join(ROOT,'game/data/net'))); print('net folder',sz//1000,'kB; drives',os.path.getsize(os.path.join(ROOT,'game/data/drives.json.gz'))//1000,'kB')

"""ground_compare.py OLD NEW: what differs between two trees on the ground and in the net, listed by place: kerb heights (dropped kerbs), road and footway areas, islands, entries of the hand-made lists,
crossings, signals, stop posts, mini-roundabouts, lanes gone or new, lanes that come nearer to a bus line, furniture of the net by kind. Every line wants a reason before a release."""
import sys,os,json,gzip,glob,struct,math,re,subprocess,collections,numpy as np,shapely
from scipy import ndimage
from scipy.spatial import cKDTree
from shapely.geometry import LineString,Point
A,B=sys.argv[1:3]; J=lambda p:json.load(gzip.open(p)); D=J(B+'/game/data/drives.json.gz'); BUS={r:LineString(np.array(v['line'],float).reshape(-1,2)/10) for r,v in D.items()}; total=0
def where(x,y):
    d,r=min((g.distance(Point(x,y)),r) for r,g in BUS.items()); return f'({x:.0f}, {y:.0f}) '+(f'{r} {BUS[r].project(Point(x,y)):.0f}, {d:.0f} m off' if d<60 else 'off the routes')
def say(t,L):
    global total; total+=len(L); print(f'== {t}: {len(L)}'); [print('  ',l) for l in L[:60]]
def un16(b,n): a=np.frombuffer(b[:n],'u1').astype(int)|np.frombuffer(b[n:2*n],'u1').astype(int)<<8; return (np.cumsum((a>>1)^-(a&1))+32768)%65536-32768
def cell(p,X0,Y0):
    b=gzip.open(p).read(); _,nv,nl,nk,nb,nwv,nwi,ndv,ndi,nw,_=struct.unpack_from('<11I',b); o=52; x=un16(b[o:],nv); y=un16(b[o+2*nv:],nv); o+=4*nv; c=[np.frombuffer(b,'u1',nv,o+i*nv) for i in range(4)]
    ras=np.frombuffer(b[len(b)-nw-250000:len(b)-nw],'u1').reshape(500,500); return np.stack([x/256+X0+125,y/256+Y0+125],1),c,ras
names=lambda t:{os.path.basename(f)[:-7] for f in glob.glob(t+'/game/data/ground/*.bin.gz')}
H=[];R=[];I=[]; na,nb=names(A),names(B)
def isles(ras,X0,Y0):
    lab,n=ndimage.label(ras>1); out=[]
    for i,s in enumerate(ndimage.find_objects(lab)):
        if s[0].start==0 or s[1].start==0 or s[0].stop==500 or s[1].stop==500: continue
        m=lab[s]==i+1; a=m.sum()/4
        if a>=1: yy,xx=np.nonzero(m); out.append((X0+(s[1].start+xx.mean()+.5)/2,Y0+(s[0].start+yy.mean()+.5)/2,a))
    return out
def groups(P,r=3.):
    if not len(P): return []
    from scipy.sparse.csgraph import connected_components; T=cKDTree(P); n,l=connected_components(T.sparse_distance_matrix(T,r)); return [np.nonzero(l==i)[0] for i in range(n)]
for c in sorted(na&nb):
    pa,pb=[f'{t}/game/data/ground/{c}.bin.gz' for t in(A,B)]
    if open(pa,'rb').read()==open(pb,'rb').read(): continue
    X0,Y0=[int(v)*250 for v in c.split('_')]; (va,ca,ra),(vb,cb,rb)=cell(pa,X0,Y0),cell(pb,X0,Y0)
    K=[(v[(q[0]==2)],q[1][q[0]==2].astype(int)) for v,q in((va,ca),(vb,cb))]
    for (P,u),(Q,w),s in((K[0],K[1],1),):
        if len(P) and len(Q):
            T=cKDTree(Q); nn=T.query_ball_point(P,.35); dif=np.array([min((w[j]-u[i] for j in n),key=abs) if n else 0 for i,n in enumerate(nn)]); k=np.nonzero(abs(dif)>=4)[0]
            for g in groups(P[k]): q=k[g]; H.append(f'{where(*P[q].mean(0))}: {np.median(u[q]):.0f} -> {np.median(u[q]+dif[q]):.0f} cm, {len(q)} points')
    ch=(ra<=1)!=(rb<=1); lab,n=ndimage.label(ndimage.binary_opening(ch,np.ones((2,2)))); 
    for i in range(1,n+1):
        m=lab==i
        if m.sum()<8: continue
        yy,xx=np.nonzero(m); R.append(f'{where(X0+xx.mean()/2,Y0+yy.mean()/2)}: {m.sum()/4:.0f} m2 '+('footway to road' if (rb[m]<=1).mean()>.5 else 'road to footway'))
    a,b=isles(ra,X0,Y0),isles(rb,X0,Y0)
    for t,p,q in(('gone',a,b),('new',b,a)): I+=[f'{where(x,y)}: {t}, {s:.0f} m2' for x,y,s in p if not any(math.hypot(x-u,y-v)<1.5 and .7<s/z<1.4 for u,v,z in q)]
print('cells only in one tree:',sorted(na^nb)); say('kerb heights',H); say('road and footway, from 2 m2',R); say('islands',I)
def lists(t):
    o=subprocess.run([sys.executable,'-B','-c','import sys,json;sys.path.insert(0,sys.argv[1]+"/tools");import ground_places as G;print(json.dumps({k:[repr(e) for e in v] for k,v in vars(G).items() if k.isupper() and isinstance(v,(list,tuple))}))',t],capture_output=True,text=True,cwd=t); return json.loads(o.stdout.splitlines()[-1])
a,b=lists(A),lists(B); say('hand-made lists, entries gone',[f'{k}: {e[:150]}' for k in a for e in a[k] if e not in b.get(k,[])]); say('hand-made lists, entries new',[f'{k}: {e[:110]}' for k in b for e in b[k] if e not in a.get(k,[])])
ia,ib=[J(t+'/game/data/net/index.json.gz') for t in(A,B)]
for k,xy in(('crossings',lambda e:e[:2]),('signals',lambda e:e[1:3]),('poles',lambda e:e[6:8]),('minis',lambda e:(e['x'],e['y']))):
    p,q=ia[k],ib[k]; say(f'{k} {len(p)} -> {len(q)}',[f'{where(*xy(e))}: {t} {str(e)[:110]}' for t,m,n in(('was',p,q),('now',q,p)) for e in m if e not in n])
def net(t):
    L={};F=collections.defaultdict(list)
    for f in glob.glob(t+'/game/data/net/t_*.json.gz'):
        d=J(f)
        for l in d['lanes']: L[l[0]]=(np.cumsum(np.array(l[8],float).reshape(-1,2),0)/10,l)
        for c in d['furn']:
            for r in c[2]: F[r[0]].append(tuple(r[1:3]))
    return L,F
(la,fa),(lb,fb)=net(A),net(B); print('lanes',len(la),'->',len(lb)); say('lanes gone or new',[f'{where(*p[len(p)//2])}: lane {i} {t}' for t,m,n in(('gone',la,lb),('new',lb,la)) for i,(p,l) in m.items() if i not in n])
say('furniture of the net',[f'{where(*p)}: {k} {t}' for k in sorted({*fa,*fb}) for t,m,n in(('gone',fa,fb),('new',fb,fa)) for p in m.get(k,[]) if p not in n.get(k,[])])
C=[];mv=0
for i,(p,l) in lb.items():
    if i not in la or len(p)<2 or len(la[i][0])<2 or np.array_equal(p,la[i][0]): continue
    mv+=1; g,h=LineString(p),LineString(la[i][0])
    for r,b in BUS.items():
        if b.distance(g)>4.5: continue
        w=[]
        for u in np.arange(0,g.length+.5,1):
            q=g.interpolate(u); z=h.interpolate(h.project(q)); d1,d0=b.distance(q),b.distance(z)
            if .6<d0<4.5 and d1<d0-.1: w.append((d0-d1,d0,d1,b.project(q)))
        if w: x=max(w); C.append(f'{r} {min(v[3] for v in w):.0f}-{max(v[3] for v in w):.0f}: lane {i} {x[1]:.2f} -> {x[2]:.2f} m')
print('lanes with another line:',mv); say('lanes nearer to a bus line by 10 cm or more',sorted(C)); print('differences:',total)

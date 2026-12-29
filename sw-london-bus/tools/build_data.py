"""Builds data/*.json.gz and terrain.i16.gz from the open sources in SOURCES.md.
usage: python3 -I tools/build_data.py <atlas_dir> <demo_london_dir> <bus_routes.json> <tree_csv> <out_dir>
World frame: metres, x east, y north, origin at ORIGIN below. Integers are decimetres unless noted."""
import sys,os,json,gzip,math,re,csv,heapq,collections,array
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from stops import stops,ENDS
from shapely.geometry import LineString,Point,Polygon,box
from shapely.ops import unary_union
from shapely.strtree import STRtree
from shapely.prepared import prep
import pyproj
ATLAS,DEMO,BUS,TREES,OUT=sys.argv[1:6]
LON0,LAT0=-0.200473,51.506427; KX,KY=69288.23952559766,111319.49079327358
OX,OY=-9000.0,-8500.0                       # atlas metres of our origin (Teddington side of Strawberry Hill)
def ll(lon,lat): return ((lon-LON0)*KX-OX,(lat-LAT0)*KY-OY)
def dm(v): return int(round(v*10))
def flat(pts): return [dm(c) for p in pts for c in p]
def save(name,obj):
    b=json.dumps(obj,separators=(',',':'),ensure_ascii=False).encode()
    with gzip.GzipFile(os.path.join(OUT,name+'.json.gz'),'wb',9,mtime=0) as f: f.write(b)
    print(f'{name:10s} raw {len(b)/1e6:6.2f} MB  gz {os.path.getsize(os.path.join(OUT,name+".json.gz"))/1e6:5.2f} MB')
CLIP=box(*ll(-0.3795,51.374),*ll(-0.228,51.4885))

# ---- roads
links={}; pave=[]
bx=CLIP.bounds
c0=math.floor((bx[0]+OX+4000)/1000);c1=math.floor((bx[2]+OX+4000)/1000)
r0=math.floor((bx[1]+OY+4000)/1000);r1=math.floor((bx[3]+OY+4000)/1000)
KEEP=('highway','name','ref','lanes','lanes:forward','lanes:backward','oneway','maxspeed','bridge','tunnel','layer','junction','service','access','motor_vehicle','width','surface')
for c in range(c0,c1+1):
  for r in range(r0,r1+1):
    p=f'{ATLAS}/r{r+21:02d}/c{c+18:02d}.json.gz'
    if not os.path.exists(p): continue
    d=json.load(gzip.open(p)); cx,cy=1000*c-3500-OX,1000*r-3500-OY
    for w in d[2]:
        t={k:w[3][k] for k in KEEP if k in w[3]}
        for l in w[4]:
            if l[0] in links: continue
            pts=[(l[i]/100+cx,l[i+1]/100+cy) for i in range(6,len(l),2)]
            links[l[0]]=dict(way=w[0],a=l[2],b=l[3],pts=pts,t=t,L=l[1]/100)
    for q in d[4]:
        rings=[[(g[i]/100+cx,g[i+1]/100+cy) for i in range(0,len(g),2)] for g in q[2:]]
        pave.append((q[0],q[1],rings))
# The extract stops at the Greater London boundary, mid-river. Hampton Court Bridge and the station
# turnaround come from the published R68 line instead (their road surface is not in surface.json).
def syn(i,a,b,pts,t):
    q=[(x-OX,y-OY) for x,y in pts]; links[i]=dict(way=0,a=a,b=b,pts=q,t=t,L=LineString(q).length)
syn(9000001,2940207558,-1,[(-9813,-11372),(-9818,-11389),(-9872,-11505),(-9877,-11518)],{'highway':'primary','name':'Hampton Court Bridge','ref':'A309','bridge':'yes','lanes':'2','synthetic':'yes'})
syn(9000002,-1,-1,[(-9877,-11518),(-9874,-11523),(-9866,-11539),(-9871,-11565),(-9887,-11572),(-9890,-11560),(-9884,-11535),(-9879,-11530),(-9877,-11518)],{'highway':'unclassified','name':'Station Approach','oneway':'yes','synthetic':'yes'})
print('links',len(links),'pavement',len(pave))

# ---- route matching (links graph, buses may use restricted roads; wrong-way costs extra)
ids=list(links); geoms=[LineString(links[i]['pts']) for i in ids]; tree=STRtree(geoms)
adj=collections.defaultdict(list)
CLS={'trunk':1,'primary':1,'secondary':1,'tertiary':1.02,'unclassified':1.1,'residential':1.35,'trunk_link':1,'primary_link':1,'service':1.8,'living_street':2,'pedestrian':2.2,'track':9}
inb={}
for f in json.load(open(BUS))['features']:
    l=f['properties']['line'].upper()
    if l in {k[0] for k in ENDS}: inb.setdefault(l,LineString([ll(*p) for p in f['geometry']['coordinates']]))
base={}
for n,i in enumerate(ids):
    k=links[i]; base[i]=k['L']*CLS.get(k['t'].get('highway'),2)
    adj[k['a']].append((k['b'],i,1)); adj[k['b']].append((k['a'],i,-1))
def wrong(k,d):
    o=k['t'].get('oneway'); rb=k['t'].get('junction') in('roundabout','circular')
    return (o in('yes','1','true') or rb) and d<0 or (o=='-1' and d>0)
def snap(p):
    c=[]
    for n in tree.query(Point(p).buffer(45)):
        i=ids[n]; k=links[i]
        if k['t'].get('highway') in('track','pedestrian') : continue
        g=geoms[n]; d=g.distance(Point(p)); c.append((d*(1 if CLS.get(k['t'].get('highway'),2)<1.8 else 2.5),i,g.project(Point(p))/max(g.length,1e-6)))
    c.sort(); return c[:4]
def match(st,guide):
    pre=prep(guide.buffer(28)) if guide else None
    cost={}
    def ec(i):
        if i not in cost: cost[i]=base[i]*(1 if pre is None or pre.contains(geoms[pos[i]]) else 6)
        return cost[i]
    # layered shortest path over candidate (link,direction) per stop
    layers=[[(i,f,d) for (dd,i,f) in snap(ll(s[3],s[2])) for d in(1,-1)] for s in st]
    dd0={}
    for s in st:
        for (q,i,f) in snap(ll(s[3],s[2])): dd0[(id(s),i)]=q
    best=[{}]; back=[{}]
    for (i,f,d) in layers[0]: best[0][(i,d)]=dd0[(id(st[0]),i)]*6+(400 if wrong(links[i],d) else 0); back[0][(i,d)]=None
    fr={ (n,i):f for n,L in enumerate(layers) for (i,f,d) in L}
    def side(n,i,d):                                         # UK stops sit on the left of the direction of travel
        g=geoms[pos[i]]; p=ll(st[n][3],st[n][2]); u=g.project(Point(p)); a=g.interpolate(max(0,u-2)); b=g.interpolate(min(g.length,u+2))
        z=((b.x-a.x)*(p[1]-a.y)-(b.y-a.y)*(p[0]-a.x))*d; return 0 if z>=0 else 60
    for n in range(1,len(st)):
        best.append({}); back.append({})
        for (i,d),c in best[n-1].items():
            k=links[i]; f=fr[(n-1,i)]; end=k['b'] if d>0 else k['a']
            rem=(1-f if d>0 else f)*ec(i)*(5 if wrong(k,d) else 1)
            tgt=collections.defaultdict(list); lim=9e9
            for (j,g,e) in layers[n]:
                pen=dd0[(id(st[n]),j)]*6+side(n,j,e)
                m=links[j]
                if j==i and e==d and (g-f)*d>=0:
                    v=c+abs(g-f)*ec(i)+pen
                    if v<best[n].get((j,e),9e18): best[n][(j,e)]=v; back[n][(j,e)]=((i,d),[])
                tgt[m['a'] if e>0 else m['b']].append((j,e,(g if e>0 else 1-g)*ec(j)*(5 if wrong(m,e) else 1)+pen))
            dist={end:0}; prev={}; h=[(0,end,i)]; left=set(tgt); seen=set()
            while h and left:
                q,u,via=heapq.heappop(h)
                if u in seen: continue
                seen.add(u)
                if u in left:
                    left.discard(u)
                    path=[];x=u
                    while x in prev and x!=end: path.append(prev[x][1:]); x=prev[x][0]
                    path.reverse()
                    for (j,e,extra) in tgt[u]:
                        if j==i and not path: continue
                        v=c+rem+q+extra
                        if v<best[n].get((j,e),9e18): best[n][(j,e)]=v; back[n][(j,e)]=((i,d),path)
                if q>6000: break
                for (w,j,e) in adj[u]:
                    if j==via: continue
                    nq=q+ec(j)*(5 if wrong(links[j],e) else 1)+1
                    if nq<dist.get(w,9e18): dist[w]=nq; prev[w]=(u,j,e); heapq.heappush(h,(nq,w,j))
        if not best[n]: raise SystemExit(f'no path to stop {n} {st[n]}')
    s=min(best[-1],key=best[-1].get); seq=[]
    n=len(st)-1
    chain=[s]
    out=[]
    while n>0:
        ps,path=back[n][s]; out.append((n,s,path)); s=ps; n-=1
    out.append((0,s,[])); out.reverse()
    seq=[]
    for (n,s,path) in out:
        for e in path: seq.append(e)
        if not seq or seq[-1]!=s: seq.append(s)
    # drop duplicated consecutive edges
    r=[seq[0]]
    for e in seq[1:]:
        if e!=r[-1]: r.append(e)
    return r
pos={i:n for n,i in enumerate(ids)}
routes=[]; lines=[]
for (ln,dr),st in stops().items():
    seq=match(st,inb.get(ln) if dr=='in' else None)
    pts=[];spans=[];L=0
    for (i,d) in seq:
        k=links[i]; p=k['pts'][::d]
        spans.append([dm(L),i*d])
        for q in p:
            if pts and math.dist(q,pts[-1])<0.02: continue
            if pts: L+=math.dist(q,pts[-1])
            pts.append(q)
    g=LineString(pts); ss=[]; cur=0
    for s in st:                                             # monotone chainage along the line
        P=Point(ll(s[3],s[2])); b=None
        u=cur
        while u<=min(g.length,cur+4200):
            q=g.interpolate(u); dd=P.distance(q)+ (u-cur)*0.004
            if b is None or dd<b[0]: b=(dd,u,P.distance(q))
            u+=3
        ss.append([s[0],s[1],dm(P.x),dm(P.y),dm(b[1]),round(b[2],1)]); cur=b[1]
    if ln=='33' and dr=='in': pass
    # hausdorff-style check against the published line, inbound only
    chk=''
    if dr=='in' and ln in inb:
        tl=inb[ln]; off=sum(1 for u in range(0,int(g.length),20) if tl.distance(g.interpolate(u))>30)*20
        chk=f' >30 m from published line: {off} m'
    bad=[x[0] for x in ss if x[5]>25]
    wr=sum(links[i]['L'] for i,d in seq if wrong(links[i],d))
    print(f'{ln:4s}{dr:4s}{g.length/1000:6.2f} km {len(ss)} stops wrong-way {wr:.0f} m far stops {bad}{chk}')
    routes.append(dict(route=ln,dir=dr,to=ENDS[(ln,dr)],length=dm(g.length),line=flat(pts),links=spans,stops=[x[:5] for x in ss])); lines.append(g)
corr=unary_union([g.simplify(3) for g in lines])
def near(d): return prep(corr.buffer(d))
n60,n110,n260,n420=near(60),near(110),near(260),near(420)

# ---- crop and write
R=[];names={};onr={abs(i) for r in routes for _,i in r['links']}
T=[];ti={}
for i in ids:
    k=links[i]; hw=k['t'].get('highway'); g=geoms[pos[i]]
    ok=i in onr or (n420.intersects(g) if hw in('trunk','primary','secondary','tertiary') else n60.intersects(g) if hw in('service','track') else n260.intersects(g))
    if not ok: continue
    key=json.dumps(k['t'],sort_keys=True)
    if key not in ti: ti[key]=len(T); T.append(k['t'])
    R.append([i,k['a'],k['b'],ti[key],flat(k['pts'])])
nodes={}
for r in R:
    for q in(1,2): r[q]=nodes.setdefault(r[q],len(nodes))
save('roads',dict(units='dm',tags=T,links=R)); print('road links',len(R),'km',round(sum(geoms[pos[r[0]]].length for r in R)/1000))
save('routes',routes)
P=[]
for gr,band,rings in pave:
    if len(rings[0])<3: continue
    q=Polygon(rings[0])
    if n260.intersects(q): P.append([gr,band]+[flat(x) for x in rings])
save('surface',dict(units='dm',polys=P))

# ---- buildings: parse the scene text, never run it
num=re.compile(r'house\("(p\d+)",(\[\[\[.*?\]\]\]),(\{.*?\})\)(?:\.annotate\((\{.*?\})\))?')
at=re.compile(r'\]\s*,"district"\)\.at\((-?[\d.]+),(-?[\d.]+)')
B=collections.defaultdict(list); fin={}; cov={}; roofs={}; nb=0
for d in sorted(os.listdir(DEMO+'/buildings')):
    m=re.fullmatch(r'b_(-?\d+)_(-?\d+)',d)
    if not m or not(c0-1<=int(m[1])<=c1+1 and r0-1<=int(m[2])<=r1+1): continue
    p=f'{DEMO}/buildings/{d}/scene.js.gz'
    if not os.path.exists(p): continue
    s=gzip.open(p,'rt').read(); o=at.search(s); bx0,by0=float(o[1])-OX,float(o[2])-OY
    for chunk in re.split(r'\ngroup\("',s)[1:]:
        ps=[]
        for h in num.finditer(chunk):
            rings=json.loads(h[2]); a=json.loads(h[3])
            ps.append(([[(x+bx0,y+by0) for x,y in g] for g in rings],a))
        if not ps: continue
        c=ps[0][0][0]; q=Point(sum(x for x,_ in c)/len(c),sum(y for _,y in c)/len(c))
        if not n110.contains(q): continue
        nb+=1; parts=[]
        for rings,a in ps:
            f=fin.setdefault(a.get('finish',''),len(fin)); v=cov.setdefault(a.get('cover',''),len(cov)); rf=roofs.setdefault(a.get('roof','flat'),len(roofs))
            parts.append([dm(a.get('base',0)),dm(a.get('top',3)),rf,dm(a.get('rise',0)),round(a.get('angle',0),2),f,v,dm(a.get('storey',3)),round(a.get('tint',[1])[0],2)]+[flat(g) for g in rings])
        B[f'{int(q.x//250)}_{int(q.y//250)}'].append(parts)
save('buildings',dict(units='dm',cell=250,part=['base','top','roof','rise','angle_rad','finish','cover','storey','tint','rings...'],finish=list(fin),cover=list(cov),roof=list(roofs),cells=B)); print('buildings',nb,'finishes',len(fin))

# ---- street trees (OSGB to local)
tr=pyproj.Transformer.from_crs(27700,4326,always_xy=True); K={}; TT=[]
n45=near(130)
with open(TREES,encoding='utf8',errors='replace') as f:
    for r in csv.DictReader(f):
        try: e,n=float(r['Ox']),float(r['Oy'])
        except: continue
        if not(508000<e<525500 and 165000<n<180500): continue
        x,y=ll(*tr.transform(e,n))
        if n45.contains(Point(x,y)): TT.append([dm(x),dm(y),K.setdefault(r['Display name'],len(K))])
save('trees',dict(units='dm',kinds=list(K),trees=TT)); print('trees',len(TT))

# ---- terrain, 20 m grid, int16 little-endian, 2 cm units, rows north to south
pages={}
def page(c,r):
    if (c,r) not in pages:
        p=f'{DEMO}/terrain/{c}_{r}.gz'
        if os.path.exists(p): a=array.array('h'); a.frombytes(gzip.open(p).read()); pages[c,r]=a
        else: pages[c,r]=None
    return pages[c,r]
def H(x,y):
    u=round((x+22000)*.1);v=round((21000-y)*.1);c,r=u//500,v//500;a=page(c,r)
    return a[(v-r*500)*502+(u-c*500)] if a else 0
x0,y0,x1,y1=[round(v/20)*20 for v in CLIP.bounds]; W=(x1-x0)//20+1;Hh=(y1-y0)//20+1
a=array.array('h',[H(x0+i*20+OX,y1-j*20+OY) for j in range(Hh) for i in range(W)])
with gzip.GzipFile(OUT+'/terrain.i16.gz','wb',9,mtime=0) as f: f.write(a.tobytes())
json.dump(dict(x0=x0,y1=y1,step=20,width=W,height=Hh,scale=0.02,origin=dict(lon=LON0+OX/KX,lat=LAT0+OY/KY,mPerDegLon=KX,mPerDegLat=KY)),open(OUT+'/terrain.json','w'),indent=1)
print('terrain',W,Hh,min(a)*.02,max(a)*.02)

"""Bakes the ground: one gzipped binary per 250 m cell in game/data/ground/.
usage: python3 tools/ground_bake.py [all | first | cx_cy ...] [-j procs]
Layout, see decode() in game/world/ground.js. Header: 11 x u32 (magic, counts of land vertices, land indices, kerb and bank indices, water vertices, water indices,
  decal vertices, decal indices, webp bytes, 0), 2 x f32 (water levels). Then arrays with no padding, 16-bit ones split into low and high byte planes:
  land x, y (delta, zigzag; 1/256 m from the cell centre), kind, up (cm above height()), ang (64ths of pi), tint; indices (next unused index minus index); kerb and bank edges as
  pairs of land vertices; water x, y, level, indices; decals x, y, mode, u, v, up + rnd, indices; u8 raster 500x500 of kinds at 0.5 m, south to north;
  webp 512x512 at 0.5 m (R kerb distance, G wear, B leaves)"""
import glob,sys,os,io,json,gzip,math,struct,collections,time
import numpy as np, shapely
from shapely.geometry import Polygon,LineString,MultiLineString,Point,box,MultiPolygon
from shapely.strtree import STRtree
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from PIL import Image,ImageDraw
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from net_common import World,load,xy,width,oneway,split,laneoff,ROOT
from net_kerbs import LAST
import shapely.ops, ground_places as GP, ground_paint as GPA
OUT=os.path.join(ROOT,'game/data/ground')
ROAD,SERVICE,KERB,FLAGS,TOWN,TARMAC,BRICK,GRAVEL,LAWN,ROUGH,SOIL,BANK,CONC=range(13); SETTS=16; MIXED=17; ROADSETT=18; ROADPAV=19      # the last two: side streets paved in setts or block paviors, carriageway like any other
MAINHW={'primary','secondary','trunk','tertiary','primary_link','trunk_link','secondary_link','tertiary_link'}
CELL=250; TILE=12.5; Q=256
def polys(g):
    if g is None or g.is_empty: return []
    return [p for p in shapely.get_parts(g) if p.geom_type=='Polygon' and p.area>1e-4] if g.geom_type!='Polygon' else [g]
def hsh(*a):
    h=2166136261
    for v in a: h=((h^(int(v)&0xffffffff))*16777619)&0xffffffff; h^=h>>13
    return (h*2654435761&0xffffffff)/4294967296
def slot(cx,cy,q):
    """kerbside parking place from the net bake -> x, y; drives are not on the road"""
    try: return None if q[3]==2 else (q[0]/10,q[1]/10)
    except Exception: return None
def jogs(ring,step=.05,win=1.,q=.1):
    """places where a kerb line (closed ring) or painted line steps sideways: straight on before and after, moved over within a metre -> x, y, step"""
    g=LineString(ring); n=int(g.length/q); closed=g.is_ring
    if n<45: return []
    c=shapely.get_coordinates(shapely.line_interpolate_point(g,np.arange(n)*g.length/n)); m=15; w=int(win/q)
    I=np.arange(n) if closed else np.arange(m,n-m-w); at=lambda i:c[i%n]
    a0,a1,b0,b1=at(I-m),at(I),at(I+w),at(I+w+m); u=a1-a0; v=b1-b0; lu,lv=np.hypot(*u.T),np.hypot(*v.T); ok=(lu>.985*m*q*g.length/n/q)&(lv>.985*m*q*g.length/n/q)
    u/=np.maximum(lu,1e-6)[:,None]; v/=np.maximum(lv,1e-6)[:,None]; tn=u[:,0]*v[:,1]-u[:,1]*v[:,0]; f=u+v; f/=np.maximum(np.hypot(*f.T),1e-6)[:,None]
    d=b0-a1; off=f[:,0]*d[:,1]-f[:,1]*d[:,0]; hit=ok&(np.abs(tn)<.12)&((u*v).sum(1)>0)&(np.abs(off)>step); ld=np.maximum(np.hypot(*d.T),1e-6); s1=(u[:,0]*d[:,1]-u[:,1]*d[:,0])/ld; s2=(d[:,0]*v[:,1]-d[:,1]*v[:,0])/ld; hit&=(s1*s2<0)&(np.minimum(np.abs(s1),np.abs(s2))>.04); far=lambda a,b,r:np.abs((lambda e:np.arctan2(r[:,0]*e[:,1]-r[:,1]*e[:,0],(r*e).sum(1)))(b-a))<.3
    J=lambda i:i if closed else np.clip(i,0,n-1)
    hit&=far(at(J(I-m-22)),at(J(I-m-7)),u)&far(at(J(I+w+m+7)),at(J(I+w+m+22)),v); o=[]     # not beside a street corner; out and back again, not the start of a bend
    for i in np.where(hit)[0]:
        p=(a1[i]+b0[i])/2
        if o and math.hypot(p[0]-o[-1][0],p[1]-o[-1][1])<2.5:
            if abs(off[i])>o[-1][2]: o[-1]=(p[0],p[1],abs(off[i]))
        else: o.append((p[0],p[1],abs(off[i])))
    return o
SPOTS=[(3045.2,4203.7),(2950.4,4206.8),(2216.,3906.1),(3360.,5172.),(3661.4,4871.8),(2079.2,3845.4),(-164.4,1032.8),(3394.7,5399.9),(1817.7,3257.8),(154.6,-293.8),(51.,442.9)]
def ease(S):
    """the kerb line drawn as a long hand would: small steps and burrs averaged out over a couple of metres, real corners left as they are"""
    from scipy.ndimage import gaussian_filter1d
    def ring(r):
        g=LineString(r); n=int(g.length/.2)
        if n<60: return r
        c=shapely.get_coordinates(shapely.line_interpolate_point(g,np.arange(n)*g.length/n)); z=gaussian_filter1d(c,min(10.,n/40),axis=0,mode='wrap'); wide=gaussian_filter1d(c,8.,axis=0,mode='wrap')
        t=np.roll(wide,-8,0)-np.roll(wide,8,0); t=np.arctan2(t[:,1],t[:,0]); d=np.abs(np.angle(np.exp(1j*(np.roll(t,-10)-np.roll(t,10)))))     # turn within 4 m
        k=np.clip((.42-d)/.2,0,1); k=gaussian_filter1d(np.minimum.reduce([np.roll(k,j) for j in(-9,-6,-3,0,3,6,9)]),4.,mode='wrap'); m=z-c; h=np.hypot(*m.T); m*=np.minimum(1,.3/np.maximum(h,1e-6))[:,None]
        c=c+m*k[:,None]
        for x,y in SPOTS:                                        # blunt ends of patches that tools/ground_jogs.py found: drawn over seven metres instead
            q=np.hypot(c[:,0]-x,c[:,1]-y)
            if q.min()<1.5: w=np.clip((7.5-q)/4,0,1); w=w*w*(3-2*w); z=gaussian_filter1d(c,min(11.,n/20),axis=0,mode='wrap')-c; h=np.hypot(*z.T); c=c+z*(np.minimum(1,.35/np.maximum(h,1e-6))*w)[:,None]
        return c
    out=[]
    for p in polys(S):
        q=Polygon(ring(p.exterior.coords),[ring(h.coords) for h in p.interiors])
        out.append(q if q.is_valid else q.buffer(0))
    return shapely.union_all(out).simplify(.015)
_j=os.path.join(ROOT,'tools/ground_joins.json'); JOINS=json.load(open(_j)) if os.path.exists(_j) else []; STATJ=[]
class Bake:
    def __init__(s):
        w=s.w=World(); w.buildings(); s.B=list(w._b); s.B0=w._b0; s.bt0=STRtree(s.B0)      # B0: before fronts were set back, or a shopping street stops being one
        f=os.path.join(ROOT,'tools/survey/lidar_barnes.json.gz')
        if os.path.exists(f): s.B+=[g for g in(Polygon(xy(b['parts'][0][9])).buffer(0) for b in json.load(gzip.open(f))['missing']) if not g.is_empty]        # Barnes, which the building source leaves out
        f=os.path.join(ROOT,'tools/survey/lidar_gaps.json.gz')
        if os.path.exists(f): s.B+=[g for g in(Polygon(xy(b['parts'][0][9])).buffer(0) for b in json.load(gzip.open(f))['missing']) if not g.is_empty]        # houses in neither map, traced from the laser heights
        s.bt=STRtree(s.B)
        s.paved={}; f=os.path.join(ROOT,'data/ground_fronts.json.gz')      # shops, pubs, offices 0; garages, fire stations, works 1: no garden in front
        for x,y,k in json.load(gzip.open(f)) if os.path.exists(f) else []:
            q=Point(x/10,y/10)
            for i in s.bt.query(q,'intersects'): s.paved[shapely.to_wkb(s.B[i])]=k
        s.fuel=[]; f=os.path.join(ROOT,'tools/survey/ground_forecourts.json.gz')      # petrol stations: tarmac up to the footway, concrete under the canopy, no kerbs inside
        for g,c in json.load(gzip.open(f)) if os.path.exists(f) else []: s.fuel.append((Polygon(g).buffer(0),shapely.union_all([Polygon(q).buffer(0) for q in c]) if c else Polygon()))
        s.shops=[]; f=os.path.join(ROOT,'tools/survey/ground_shops.json.gz')       # shopfronts of the buildings survey: paved from the wall to the kerb; houses that are none after all: a garden again
        if os.path.exists(f):
            z=json.load(gzip.open(f))
            for x,y in z['houses']:
                for i in s.bt.query(Point(x,y),'intersects'): s.paved.pop(shapely.to_wkb(s.B[i]),None)
            for x0,y0,x1,y1,nx,ny,k in z['shops']:
                L=math.hypot(x1-x0,y1-y0)+1e-9; u=np.array([x1-x0,y1-y0])/L*.3; a,b,n=np.array([x0,y0])-u,np.array([x1,y1])+u,np.array([nx,ny]); s.shops.append((Polygon([a-n*.4,b-n*.4,b+n*(k+.3),a+n*(k+.3)]),math.atan2(y1-y0,x1-x0)))
        s.links=[]; 
        for l in w.links.values():
            t=w.tags[l[3]]; s.links.append((l[0],t,LineString(xy(l[4])),l[1],l[2]))
        s.lt=STRtree([l[2] for l in s.links]); s.node=collections.defaultdict(list)
        for i,l in enumerate(s.links): s.node[l[3]].append((i,0)); s.node[l[4]].append((i,1))
        try: s.patch=[Polygon(xy(p)).buffer(0) for p in load('game/data/net/patch.json.gz')]
        except Exception: s.patch=[]
        s.pt=STRtree(s.patch)
        s.hw=[t.get('highway') for _,t,*_ in s.links]
        s.parks=[(k,Polygon(o).buffer(0)) for k,o in GP.PARKS.values()]
        r=json.load(open(os.path.join(ROOT,'tools/ground_river.json')))
        s.river=[Polygon(xy(p[0]),[xy(h) for h in p[1:]]).buffer(0) for p in r['polys']]; s.rc=cKDTree(np.array(r['centre'])/10); s.rl=np.array(r['level'])
        s.routes=[LineString(xy(x['line'])) for x in w.routes.values()]; s.corr=shapely.union_all([g.simplify(2) for g in s.routes])
        t=load('data/trees.json.gz'); s.trees=np.array([q[:2] for q in t['trees']])/10; s.trk=cKDTree(s.trees)
        s.oag=[]; s.oak=[]; KA={'landuse=grass':LAWN,'leisure=garden':LAWN,'landuse=village_green':LAWN,'leisure=playground':TARMAC,'landuse=forest':ROUGH,'natural=wood':ROUGH,'natural=grassland':ROUGH,'natural=scrub':SOIL,'natural=shrubbery':SOIL,'landuse=flowerbed':SOIL}
        try: OS=load('data/survey/osm_r68.json.gz')
        except Exception: OS=dict(areas=[],parking=[])
        for a,k in [(a,KA.get(a.get('kind'))) for a in OS['areas']]+[(a,TARMAC) for a in OS['parking']]:
            for q in a.get('poly',[]) if k is not None else []:
                g=Polygon(xy(q[0]),[xy(h) for h in q[1:]]).buffer(0)
                if 12<g.area<20000: s.oag.append(g.simplify(.15)); s.oak.append(k)
        f=os.path.join(ROOT,'tools/ground_barnes.json')           # Barnes, from the map (tools/ground_barnes.py)
        if os.path.exists(f):
            m=json.load(open(f))                                  # its parks come with GP.PARKS
            for k,q in m['areas']: s.oag.append(Polygon(xy(q)).buffer(0).simplify(.15)); s.oak.append(globals()[k])
        f=os.path.join(ROOT,'tools/ground_greens.json'); s.deep=[box(5800,0,1e5,1e5)]           # beside the 285 (tools/ground_greens.py)
        if os.path.exists(f):
            m=json.load(open(f)); s.deep+=[Polygon(xy(q)).buffer(0) for q in m['deep']]
            for k,q in m['areas']: s.oag.append(Polygon(xy(q)).buffer(0)); s.oak.append(globals()[k])
        s.deep=shapely.union_all(s.deep); shapely.prepare(s.deep)
        s.oa=STRtree(s.oag)
        s.town={}; s.townm={}; s.mouths=s.find_mouths()
        s.mt=STRtree([Point(m['x'],m['y']) for m in s.mouths])
        try: s.netix=load('game/data/net/index.json.gz')
        except Exception: s.netix=dict(poles=[],signals=[],crossings=[]); print('no net data yet')
        s.slots=[]
        for f in glob.glob(os.path.join(ROOT,'game/data/net/t_*.json.gz')):
            for px,py,it in json.load(gzip.open(f)).get('park',[]):
                for q in it: s.slots.append(slot(px,py,q))
        s.slots=np.array([q for q in s.slots if q],float).reshape(-1,2)
        s.names=collections.defaultdict(list)
        for i,l in enumerate(s.links):
            if l[1].get('name'): s.names[l[1]['name']].append(i)
    def find_mouths(s):
        """where a lesser road runs into a greater one: the give-way line, and the dropped kerbs beside it"""
        out=[]; rank=lambda i:{'trunk':6,'primary':6,'secondary':5,'tertiary':4,'unclassified':3,'residential':3,'living_street':2,'pedestrian':1,'service':1,'track':0}.get((s.hw[i] or '').replace('_link',''),2)
        for nd_,ls in s.node.items():
            if len(ls)<3: continue
            r=sorted((rank(i) for i,_ in ls),reverse=True)
            if len(set(r))==1:                              # equal rank: the straightest pair is the through road
                if r[0]<2 or len(ls)!=3: continue
                best=None
                for a in range(3):
                    for b in range(a):
                        ha,hb=s.dir(*ls[a]),s.dir(*ls[b]); c=math.cos(ha-hb)
                        if best is None or c<best[0]: best=(c,a,b)
                major=[ls[best[1]],ls[best[2]]]
            else: major=[q for q in ls if rank(q[0])==r[0]]
            if len(major)<1: continue
            M=shapely.union_all([s.links[i][2].buffer(width(s.links[i][1])/2) for i,_ in major])
            for i,e in ls:
                if (i,e) in major: continue
                id_,t,g,*_=s.links[i]; g=g if e==0 else g.reverse(); wd=width(t); u=0
                while u<min(g.length-1,25) and M.distance(g.interpolate(u))<.35+(.0): u+=.25
                if u>=g.length-1: continue
                p=g.interpolate(u); q=g.interpolate(min(g.length,u+4)); h=math.atan2(q.y-p.y,q.x-p.x)   # h points away from the main road
                mrank=r[0]
                out.append(dict(x=p.x,y=p.y,h=h,w=wd,link=i,end=e,ow=oneway(t)*(1 if e==0 else -1),rank=rank(i),mrank=mrank,name=t.get('name'),mw=max(width(s.links[k][1]) for k,_ in major)))
        return out
    def dir(s,i,e):
        g=s.links[i][2]; g=g if e==0 else g.reverse(); p=g.interpolate(0); q=g.interpolate(min(g.length,12)); return math.atan2(q.y-p.y,q.x-p.x)
    def is_town(s,i):
        if i not in s.town:
            _,t,g,*_=s.links[i]; w=width(t)/2; n=hit=0
            if s.hw[i] in MAINHW or s.hw[i] in('pedestrian','unclassified','residential'):
                for u in np.arange(6,max(7,g.length),12):
                    p=g.interpolate(u); n+=1; k=s.bt0.query(p.buffer(w+4.6)); c=[s.B0[a] for a in k if s.B0[a].area>45 and s.B0[a].distance(p)<w+4.6]; hit+=len(c)>=1 and sum(x.area for x in c)>90
            s.town[i]=hit/max(n,1)
        return s.town[i]
    def town_at(s,i):
        """the same street, averaged over 130 m, so that paving does not change every few houses"""
        if i not in s.townm:
            g=s.links[i][2]; c=g.interpolate(.5,normalized=True); a=b=0
            for k in s.names.get(s.links[i][1].get('name'),[i]):
                q=s.links[k][2]
                if q.distance(c)<130: a+=q.length*s.is_town(k); b+=q.length
            s.townm[i]=a/max(b,1e-3)
        return s.townm[i]
    def road(s,b):
        """the carriageway in a box, its kerb line eased; the little painted roundabouts; the function that rounds inner corners"""
        BB=box(*b)
        S=s.w.surface(b); P=[s.patch[i] for i in s.pt.query(BB)]
        if P: S=shapely.union_all([S,*P],grid_size=.01)
        minis=[]
        if not S.is_empty:
            ring=[s.links[int(i)][2] for i in s.lt.query(BB) if s.links[int(i)][1].get('junction') in('roundabout','circular')]
            if ring:
                RU=shapely.union_all(ring); loop=[p for p in shapely.get_parts(shapely.polygonize([shapely.node(RU)])) if p.area<220]; gap=[]      # a loop that small goes round a painted dome
                for p in polys(S):
                    for hh in p.interiors:
                        q=Polygon(hh)
                        if q.area<70 and not q.intersects(s.w.sv.U) and q.distance(RU)<9 and q.buffer(5).contains(q) and RU.intersection(q.buffer(6)).length>q.length*.8: gap.append(q); minis+=[q] if q.area>5 and any(p.contains(q.centroid) for p in loop) else []
                if gap: S=S.union(shapely.union_all([q.buffer(.05) for q in gap]))
        # round the corners of junction mouths, keep every real island
        def close(g,r,amax):
            Z=g.buffer(r,quad_segs=8).buffer(-r,quad_segs=8); add=[p for p in polys(Z.difference(g.buffer(.02))) if p.area<amax or p.area<14 and P and any(p.distance(q)<.05 for q in P)]
            return shapely.union_all([g,*[p.buffer(.06).intersection(Z) for p in add]],grid_size=.01) if add else g      # never past the eased curve: a sliver that sticks out is a jog in the kerb
        if not S.is_empty:                                    # ease the little steps where one link is wider than the next
            near6=S.buffer(.62); Z=S.buffer(22,quad_segs=14).buffer(-22,quad_segs=14); st=[]
            for p in polys(Z.difference(S.buffer(.01))):
                if p.area<9 and near6.contains(p): st.append(p)
                else: st+=[q for q in polys(p.intersection(near6).buffer(-.004).buffer(.004)) if q.area<9 and q.boundary.intersection(p.boundary).length>.96*q.length]
            if st: S=shapely.union_all([S,*[p.buffer(.03).intersection(Z) for p in st]],grid_size=.01)
        S=close(S,3.2,5.); S=shapely.union_all(polys(S.buffer(.01))) if not S.is_empty else S
        if not S.is_empty: S=ease(S)
        for q in LAST:                                       # carriageway between the kerb table and an island
            if Polygon(q).intersects(BB): S=S.union(Polygon(q))
        if S.intersects(s.w.sv.U): S=S.difference(s.w.sv.U)   # refuges
        return S,minis,close
    # ---- one cell
    def cell(s,cx,cy):
        x0,y0=cx*CELL,cy*CELL; b=(x0-32,y0-32,x0+CELL+32,y0+CELL+32); C=box(x0,y0,x0+CELL,y0+CELL); BB=box(*b)
        S,minis,close=s.road(b)
        near=[int(i) for i in s.lt.query(BB)]
        svc=[s.links[i][2].buffer(width(s.links[i][1])/2) for i in near if s.hw[i] in('service','track')]
        named=[i for i in near if s.hw[i] not in('service','track')]
        NM=shapely.union_all([s.links[i][2].buffer(width(s.links[i][1])/2,cap_style='flat',quad_segs=4) for i in named]) if named else Polygon()
        SV=shapely.union_all(svc).difference(NM) if svc else Polygon()
        S=S.simplify(.03); S=S.union(S.buffer(.2,join_style='mitre',mitre_limit=2).buffer(-.2,join_style='mitre',mitre_limit=2)).buffer(0)      # slits a hand wide in the carriageway, a kerb to the wheels, are closed
        K=S.buffer(.15,join_style='mitre',mitre_limit=2).difference(S)
        wk=[p for _,p in GP.along(GP.WIDEKERB) if p.intersects(BB)]
        if wk: K=K.union(S.buffer(.3,join_style='mitre',mitre_limit=2).difference(S).intersection(shapely.union_all(wk)))
        SK=S.union(K)
        fw=[]
        for i in named:
            hw=s.hw[i]; g=s.links[i][2]; w=width(s.links[i][1])/2; e=2.7 if hw in MAINHW else 2.1
            if hw=='living_street': e=1.6
            fw.append(g.buffer(w+e,quad_segs=6))
        sb=[g for g in s.w.sv.strips if g.intersects(BB)]; fw+=[g.buffer(2.7,quad_segs=4) for g in sb]     # the footway keeps its width beside a bay
        F=shapely.union_all(fw) if fw else Polygon()
        F=close(F,2.5,14.); 
        bi=[s.B[i] for i in s.bt.query(BB)]
        pv=[g for g in s.w.sv.paved if g.intersects(BB)]
        if pv: F=F.union(shapely.union_all(pv).difference(shapely.union_all(bi) if bi else Polygon()).buffer(-.05).buffer(.05))
        main=[i for i in named if s.hw[i] in MAINHW or s.town_at(i)>.45]
        T=Polygon()
        if main and bi:                                      # paving runs up to the shopfronts where buildings stand close
            Z=shapely.union_all([s.links[i][2].buffer(width(s.links[i][1])/2+(8.5 if s.town_at(i)>.45 else 4.6)) for i in main]+[g.buffer(6) for g in sb])
            U=F.union(shapely.union_all(bi)); T=U.buffer(3,quad_segs=2).buffer(-3.05,quad_segs=2).intersection(Z)
            T=shapely.union_all([p for p in polys(T.buffer(-.2).buffer(.2)) if p.area>3])
        F=F.union(T).simplify(.05)
        nr=[p.difference(S.buffer(.15+e[4])) for e,p in GP.along(GP.NARROW,17) if p.intersects(BB)]      # front gardens that begin right behind a narrow footway
        F0=F
        if nr: F=shapely.union_all([p for p in polys(F.difference(shapely.union_all(nr))) if p.area>1])
        R=shapely.union_all([p for p in s.river if p.intersects(BB)]).intersection(BB) if any(p.intersects(BB) for p in s.river) else Polygon()
        deck=SK.union(F); W=R.difference(deck.buffer(.3)); wet=not W.is_empty
        parks=[(k,p.intersection(BB)) for k,p in s.parks if p.intersects(BB)]
        # private ground in front of houses, one patch per plot
        FE=F.boundary if not F.is_empty else None; plots=[]; used=deck
        BU=shapely.union_all(bi) if bi else Polygon()
        if FE is not None:
            pav=[(g,s.paved[w]) for g in bi for w in[shapely.to_wkb(g)] if w in s.paved]
            for k in(2,1,0): plots+=[(TARMAC if k else FLAGS,p,0.,128) for p in polys(shapely.union_all([g.buffer(4.5,join_style='mitre') for g,z in pav if z==k]).difference(BU).difference(deck)) if p.area>.5]
            for g in sorted(bi,key=lambda g:(round(g.centroid.x,1),round(g.centroid.y,1))):
                pk=s.paved.get(shapely.to_wkb(g))
                if g.area<38 or g.area>5000 and pk is None or not g.intersects(BB): continue
                c=g.centroid; d=g.distance(F); big=g.area>300
                far=s.deep.contains(c)
                if d<=.4 or g.distance(F0)>=(24 if big or far else 15): continue      # Castelnau's villas stand far back
                mr=np.array(g.minimum_rotated_rectangle.exterior.coords)[:4]; q=shapely.shortest_line(c,F0.boundary); e=np.array(q.coords[1])-np.array([c.x,c.y]); e/=np.hypot(*e)+1e-9
                m=[(mr[k]+mr[(k+1)%4])/2-[c.x,c.y] for k in range(4)]; k=max(range(4),key=lambda k:m[k]@e/np.hypot(*m[k])); a,bb_=mr[k],mr[(k+1)%4]; f=m[k]/np.hypot(*m[k])
                st=Polygon([a-f*1.,bb_-f*1.,bb_+f*(d+4),a+f*(d+4)]).difference(used)
                st=[p for p in polys(st) if p.area>4 and p.distance(g)<.3]
                if not st: continue
                h=hsh(c.x*10,c.y*10); u=hsh(c.x*10,c.y*10,77); ti=int(hsh(c.x,7)*255); ang=math.atan2(f[1],f[0]); p=st[0].simplify(.05); used=used.union(p); w=bb_-a; W_=np.hypot(*w); w=w/(W_+1e-9)
                strip=lambda x0,x1,y0,y1:Polygon([a+w*x0-f*1.+f*y0,a+w*x1-f*1.+f*y0,a+w*x1-f*1.+f*y1,a+w*x0-f*1.+f*y1]).intersection(p)
                if pk is not None:
                    plots.append((TARMAC if pk else FLAGS,p,ang,128))
                    if pk==2 and d>4: plots+=[(SOIL,q,ang,ti) for x0_,x1_ in((0,W_*.36),(W_*.64,W_)) for q in polys(strip(x0_,x1_,d-.6,d+4)) if q.area>.5]
                    continue
                deep=far and d>8                           # Castelnau: long front gardens, lawn and planting with a drive down one side
                if deep: base=None if big and h<.35 else LAWN if u<.68 else GRAVEL if u<.82 else SOIL; plots.append((TARMAC if base is None else base,p,ang,ti))
                elif big: plots.append((TARMAC if h<.42 else FLAGS if h<.6 else BRICK if h<.72 else LAWN,p,ang,ti)); base=None
                elif h<.36: plots.append((BRICK if u<.62 else TARMAC if u<.85 else CONC,p,ang,ti)); base=None       # the whole front given over to cars
                elif h<.46: plots.append((GRAVEL,p,ang,ti)); base=None
                else: base=FLAGS if u<.34 else GRAVEL if u<.52 else SOIL if u<.7 else LAWN; plots.append((base,p,ang,ti))
                if W_>3.4:                                       # beds along the wall and the front, a path to the door
                    dep=d+1.; add=[]
                    if base is not None and d>1.6:
                        if base!=SOIL: add+=[strip(0,W_,dep-.85,dep+4),strip(0 if u*7%1<.5 else W_-.7,.7 if u*7%1<.5 else W_,0,dep)]
                        x=W_*(.22 if h*13%1<.5 else .78); add2=strip(x-.55,x+.55,0,dep+4)
                    elif d>4 and not big: add+=[strip(0 if u*7%1<.5 else W_-.6,.6 if u*7%1<.5 else W_,0,dep)]; add2=None
                    else: add2=None
                    for z in add: plots+=[(SOIL,q,ang,ti) for q in polys(z) if q.area>.3]
                    if add2 is not None: plots+=[(BRICK if u*31%1<.45 else FLAGS,q,ang,ti) for q in polys(add2) if q.area>.3]
                    if deep and base is not None and W_>5.5 and h<.7: r=u*53%1<.5; plots+=[((GRAVEL,TARMAC,BRICK,CONC)[int(h*1000)%4],q,ang,ti) for q in polys(strip(0 if r else W_-2.9,2.9 if r else W_,0,dep+4)) if q.area>.3]
        plots+=[(FLAGS,p,a,128) for g,a in s.shops if g.intersects(BB) for p in polys(g.difference(BU).difference(deck)) if p.area>.2]
        for x,y,dx,dy,w in JOINS:                                # front paths and drives that would stop on grass or soil: carried on to the footway
            if not(x0-8<x<x0+CELL+8 and y0-8<y<y0+CELL+8): continue
            g=LineString([(x-dx*.7,y-dy*.7),(x+dx*7,y+dy*7)]); t=g.intersection(deck)
            if t.is_empty: STATJ.append((round(x),round(y))); continue
            e=g.project(Point(x,y))+Point(x,y).distance(t)+.1; q=shapely.ops.substring(g,0,e).buffer(w/2+.08,cap_style='flat').difference(deck)
            plots+=[(FLAGS if w<1.6 else TARMAC,p,math.atan2(dy,dx),128) for p in polys(q) if p.area>.05]
        NB=BU.buffer(16) if bi else Polygon()
        # ---- the arrangement: every boundary plus the tile grid, noded once, so neighbours share vertices
        dr=s.drops(cx,cy,S)
        L=[]
        def ln(g):
            if g is not None and not g.is_empty: L.append(g if g.geom_type.endswith('LineString') else g.boundary)
        ln(shapely.segmentize(S,6.)); ln(shapely.segmentize(SK,6.)); ln(F); ln(W); ln(SV)
        for a in s.oa.query(BB): ln(s.oag[a])
        for _,p in parks: ln(p.simplify(.2))
        paved=[(globals()[k],a,p) for k,a,p in((k,a,Polygon(o).buffer(0)) for k,a,o in GP.PAVED) if p.intersects(C)]
        foot=[(globals()[e[4]],p) for e,p in GP.along(GP.FOOT) if p.intersects(C)]
        for _,p in foot: ln(p.boundary.intersection(F))
        foot+=[(globals()[e[6]],p.intersection(S.buffer(e[5]).difference(S.buffer(e[4])))) for e,p in GP.along([(*e[:5],float(e[5]),*e[6:]) for e in GP.TRACK]) if p.intersects(C)]
        for _,p in foot[-len(GP.TRACK):]: ln(p)
        res=[(globals()[k],p) for k,p in GP.reserve() if p.intersects(C)]
        for _,p in res: ln(p.boundary.intersection(F)); [ln(Point(c['x'],c['y']).buffer(3.6,quad_segs=3).boundary.intersection(p)) for c in s.cross(cx,cy,8)]
        for _,p,_,_ in plots: ln(p)
        for _,_,p in paved: ln(p)
        over=[(globals()[k],a,f,p) for k,a,f,p in((k,a,f,Polygon(o).buffer(0)) for k,a,f,o in GP.OVER) if p.intersects(C)]
        for g,c in s.fuel:
            if g.intersects(C): over=[(TARMAC,0.,2,g)]+([(CONC,0.,2,c)] if not c.is_empty else [])+over      # first, so that what is laid by hand stays on top
        dz=shapely.union_all([p for e,p in GP.along(GP.DRIVES,26)]) if GP.DRIVES else Polygon()
        if dz.intersects(C):                                 # private drives: a narrow strip of setts across the footway, gravel behind the gate
            mn=[i for i in named if s.hw[i] in MAINHW]; bd=shapely.union_all([s.links[i][2].buffer(width(s.links[i][1])/2+2.9,quad_segs=6) for i in mn]+[p.buffer(2.9) for p in polys(S.difference(SV.buffer(.02)).buffer(-.3).buffer(.3))]) if mn else Polygon()
            RD=S.difference(SV.buffer(-.4).buffer(.42)).buffer(.3).buffer(-.3)      # the road itself, without splinters where a drive meets it
            for i in near:
                t,g=s.links[i][1],s.links[i][2]
                if s.hw[i]!='service' or t.get('service')!='driveway' and t.get('access')!='private' or not dz.intersects(g): continue
                g=g.intersection(dz); a=0.
                for l in shapely.get_parts(g.intersection(bd)):
                    if l.geom_type=='LineString' and l.length>.5: c=l.coords; a=math.atan2(c[-1][1]-c[0][1],c[-1][0]-c[0][0])
                over+=[(k,a,f,p.intersection(BB).difference(RD).buffer(-.08).buffer(.08)) for k,f,p in((FLAGS,0,g.buffer(5.5).intersection(bd).intersection(SV.buffer(.4))),(SETTS,1,g.buffer(1.45,cap_style='flat').intersection(bd)),(GRAVEL,0,g.buffer(width(t)/2+.3).difference(bd))) if p.intersects(C) and p.area>.2]
        stone=[]                                             # side streets the map knows as paved in setts or blocks, from the give-way line on
        for i in near:
            sf=s.links[i][1].get('surface'); 
            if sf not in('sett','cobblestone','paving_stones') or s.hw[i] in MAINHW or s.hw[i] in('footway','path','cycleway','steps','pedestrian','track'): continue
            g=s.links[i][2]; w=width(s.links[i][1]); lo,hi=0.,g.length; ends=[]
            for m in s.mouths:
                if m['link']!=i: continue
                u=g.project(Point(m['x'],m['y'])); ends.append(m)
                if m['end']==0: lo=max(lo,u)
                else: hi=min(hi,u)
            if hi-lo<2: continue
            z=shapely.ops.substring(g,lo,hi); p=[z.buffer(w/2+1.4,cap_style='flat')]
            for m in ends: x,y=m['x'],m['y']; p.append(LineString([(x,y),(x+math.cos(m['h'])*5,y+math.sin(m['h'])*5)]).buffer(w/2+6,cap_style='flat'))
            p=shapely.union_all(p).intersection(S).intersection(BB)
            if p.area>1: q_=z.interpolate(0); r_=z.interpolate(min(z.length,8)); stone.append((ROADPAV if sf=='paving_stones' else ROADSETT,math.atan2(r_.y-q_.y,r_.x-q_.x),p)); ln(p)
        bays=[(a_,t_,Polygon(p_)) for p_,a_,t_ in GP.BAYS if Polygon(p_).intersects(C)]      # bays in the carriageway laid in blocks
        for a_,_,p in bays: stone.append((ROADPAV,a_,p)); ln(p)
        for *_,p in over: ln(p)
        if not NB.is_empty: ln(NB.simplify(.8).difference(deck))
        walk=deck.difference(S)
        for x,y,r in dr:
            for q in(r,r+.9): L.append(Point(x,y).buffer(q,quad_segs=2).boundary.intersection(walk))
        for i in range(21): L.append(LineString([(x0+i*TILE,y0),(x0+i*TILE,y0+CELL)])); L.append(LineString([(x0,y0+i*TILE),(x0+CELL,y0+i*TILE)]))
        parts=[p for g in L for p in shapely.get_parts(shapely.intersection(g,C)) if p.geom_type in('LineString','LinearRing')]
        N=shapely.union_all(shapely.set_precision(np.array(parts,object),1/Q),grid_size=1/Q)
        faces=[f for f in shapely.get_parts(shapely.polygonize([N])) if f.area>2e-3]
        rp=shapely.point_on_surface(np.array(faces,object)); rx,ry=shapely.get_x(rp),shapely.get_y(rp); n=len(faces)
        inside=lambda g:shapely.contains_xy(g,rx,ry) if not g.is_empty else np.zeros(n,bool)
        kind=np.full(n,ROUGH); ang=np.zeros(n); tint=np.full(n,128)
        inb=inside(NB); kind[inb]=LAWN
        tl=[s.links[i][2].buffer(48) for i in named if s.town_at(i)>.45]
        if tl:                                               # behind the shops: yards, bins and staff parking, not lawn
            Y=shapely.union_all(tl); ky=inside(Y)&inb; kind[ky]=TARMAC
        for k,p in parks: kind[inside(p)&~inb]=ROUGH if k=='park' else LAWN
        for a in sorted(s.oa.query(BB)):                     # mapped car parks, greens and gardens, the large before the small within them
            i=inside(s.oag[a]); kind[i]=s.oak[a]
        for k,p,a,t in plots: i=inside(p); kind[i]=k; ang[i]=a; tint[i]=t
        for k,a,p in paved: i=inside(p); kind[i]=k; ang[i]=a; tint[i]=128
        IF=inside(F); 
        ll=[i for i in named] or []
        if ll:
            tr=STRtree([s.links[i][2] for i in ll]); q=tr.nearest(shapely.points(rx,ry))
            for f in np.where(IF)[0]:
                i=ll[q[f]]; g=s.links[i][2]; u=g.project(Point(rx[f],ry[f])); a=g.interpolate(max(0,u-5)); c=g.interpolate(min(g.length,u+5)); ang[f]=math.atan2(c.y-a.y,c.x-a.x)
                nm=sum(map(ord,s.links[i][1].get('name','x'))); tw=s.town_at(i)>.45
                kind[f]=TOWN if tw else TARMAC if hsh(nm)<.42 and s.hw[i] not in MAINHW else FLAGS; tint[f]=int(hsh(nm,3)*255)
        for k,p in foot: kind[inside(p)&IF]=k
        for k,p in res:                                      # reservations: paved only where a crossing leads over them
            i=inside(p)&IF; kind[i]=k; xs=[Point(c['x'],c['y']).buffer(3.6) for c in s.cross(cx,cy,8)]
            if k==ROUGH and xs: kind[i&inside(shapely.union_all(xs))]=FLAGS
        kind[inside(K)]=KERB; IS=inside(S); kind[IS]=ROAD; kind[IS&inside(SV)]=SERVICE
        for k,a,p in stone: i=inside(p)&IS; kind[i]=np.where(kind[i]==SERVICE,k+10,k); ang[i]=a      # +10: was a service road, and stays one for the wheels
        if over:
            thru=S.difference(SV.buffer(.02)).buffer(-.3).buffer(.3); main=inside(thru); edge=inside(K)&inside(thru.buffer(.4))
            for k,a,f,p in over: i=inside(p)&~main&(True if f==1 else ~edge if f==0 else ~(IF&~IS)&~edge); kind[i]=k; ang[i]=a; tint[i]=128
            for g_ in GP.GREYBLOCK: tint[inside(Polygon(g_))&(kind==BRICK)]=3
        if ll:
            for f in np.where(IS)[0]: tint[f]=int(hsh(s.links[ll[q[f]]][0]*0+sum(map(ord,s.links[ll[q[f]]][1].get('name','x'))),5)*255)
        tint[IS|(kind==KERB)]=np.clip(tint[IS|(kind==KERB)],1,255)       # 0 has a meaning in ground_shade.js: old dark kerb, brown surfacing
        for _,t_,p in bays: tint[inside(p)&IS]=t_
        for L_,w_ in((GP.DARKKERB,kind==KERB),(GP.BROWN,kind==ROAD)):
            for e,p in GP.along(L_):
                if p.intersects(BB): tint[inside(p)&w_]=0
        tint[kind==ROUGH]=np.maximum(tint[kind==ROUGH],1)      # rough grass with 0: straw
        tk=(kind==TARMAC)&IF; tint[tk]=np.maximum(tint[tk],3); kk=kind==KERB; tint[kk&(tint==2)]=3
        for e,p in GP.along(GP.TONE):
            if p.intersects(BB): tint[tk&inside(p)]=e[6]
        for e,p in GP.along(GP.GREYKERB):
            if p.intersects(BB): tint[kk&inside(p)]=2
        for p in map(Polygon,GP.DRY):
            if p.intersects(BB): tint[inside(p)&(kind==ROUGH)]=0
        bp=kind==BRICK; tint[bp]=np.maximum(tint[bp],1)       # block paving with 0: buff blocks between kerb and cycle track
        for e,p in GP.along([(*e[:5],float(e[5]),*e[6:]) for e in GP.TRACK if e[6]=='BRICK']):
            if p.intersects(BB): tint[bp&inside(p.intersection(S.buffer(e[5])))]=0
        dead=inside(W); 
        deckf=inside(R)&~dead
        M=s.mesh(faces,kind,ang,tint,dead,deckf,dr,x0,y0,C)
        ras=s.raster(faces,kind,dead,x0,y0)
        fld=s.fields(S,near,bi,x0,y0,SV)
        wat=s.water(W.intersection(C) if wet else None,R.intersection(C),x0,y0)
        dec=GPA.paint(s,cx,cy,S,near,dr,hsh,MAINHW,width,oneway,split,laneoff,minis)
        return M,wat,dec,ras,fld
    def drops(s,cx,cy,S):
        x0,y0=cx*CELL-8,cy*CELL-8; out=[]
        for i in s.mt.query(box(x0,y0,x0+266,y0+266)):
            m=s.mouths[i]
            if m['w']<2.2: continue
            sv=m['rank']<=1; bk=.9 if sv else 1.6; fx,fy=math.cos(m['h']),math.sin(m['h'])
            for sg in(1,-1):
                r=S.boundary; px,py=m['x']+fx*bk,m['y']+fy*bk
                ray=LineString([(px,py),(px-fy*sg*(m['w']/2+5),py+fx*sg*(m['w']/2+5))]).intersection(r)
                if ray.is_empty: continue
                k=min((g for g in shapely.get_parts(ray)),key=lambda g:g.distance(Point(px,py))).representative_point(); out.append((k.x,k.y,2.2 if sv else 1.1))
        for c in s.cross(cx,cy,8):
            nx,ny=-math.sin(c['h']),math.cos(c['h'])
            for sg in(1,-1): out.append((c['x']+nx*sg*c['len']/2,c['y']+ny*sg*c['len']/2,c['width']/2+.1))
        if not hasattr(s,'drv'): f=os.path.join(ROOT,'tools/survey/ground_drives.json'); s.drv=json.load(open(f)) if os.path.exists(f) else []      # openings for the cars in front gardens: [x, y, heading out to the road, width], from the front walls
        for x,y,h,w in s.drv:
            if not(x0-8<x<x0+274 and y0-8<y<y0+274): continue
            r=LineString([(x-math.cos(h)*2,y-math.sin(h)*2),(x+math.cos(h)*4,y+math.sin(h)*4)]).intersection(S.boundary)
            if not r.is_empty: k=min((g for g in shapely.get_parts(r)),key=lambda g:g.distance(Point(x,y))).representative_point(); out.append((k.x,k.y,w/2-.15))
        out+=[c for c in GP.FLUSH if x0-20<c[0]<x0+286 and y0-20<c[1]<y0+286]
        for g,_ in s.fuel:
            if g.distance(box(x0,y0,x0+266,y0+266))<4:
                i=g.buffer(-3.); u,v,w,z=g.bounds; out+=[(float(x),float(y),3.6) for x in np.arange(u+2,w,5) for y in np.arange(v+2,z,5) if i.contains(Point(x,y)) and x0-20<x<x0+286 and y0-20<y<y0+286]
        return out
    def cross(s,cx,cy,m=0):
        x0,y0=cx*CELL-m,cy*CELL-m; return [dict(x=c[0],y=c[1],h=c[2],width=c[3],len=c[4]) for c in s.netix['crossings'] if x0<=c[0]<x0+CELL+2*m and y0<=c[1]<y0+CELL+2*m]
    def mesh(s,faces,kind,ang,tint,dead,deckf,dr,x0,y0,C):
        cen=shapely.point_on_surface(np.array(faces,object)); live=[i for i in np.lexsort((np.floor((shapely.get_x(cen)-x0)/TILE)*((-1)**np.floor((shapely.get_y(cen)-y0)/TILE)),np.floor((shapely.get_y(cen)-y0)/TILE))) if not dead[i]]
        tri=[];own=[]
        for i in live:
            f=faces[i]; c=np.array(f.exterior.coords)[:-1]
            if len(c)==4 and not f.interiors and f.convex_hull.area-f.area<1e-6 and len(f.interiors)==0:
                ok=True; tri+=[c[[0,1,2]],c[[0,2,3]]]; own+=[i,i]; continue
            for t in shapely.get_parts(shapely.constrained_delaunay_triangles(f)):
                tri.append(np.array(t.exterior.coords)[:3]); own.append(i)
        T=np.round((np.array(tri)-[x0+125,y0+125])*Q).astype(int); own=np.array(own)
        ar=(T[:,1,0]-T[:,0,0])*(T[:,2,1]-T[:,0,1])-(T[:,1,1]-T[:,0,1])*(T[:,2,0]-T[:,0,0]); k=ar!=0; T,own,ar=T[k],own[k],ar[k]; T[ar<0]=T[ar<0][:,::-1]
        kd=kind[own]; walk=np.isin(kd,(KERB,FLAGS,TOWN,TARMAC)); road=(kd<=SERVICE)|(kd>=ROADSETT); kd=np.where(np.isin(kd,(ROADSETT,ROADSETT+10)),SETTS,np.where(np.isin(kd,(ROADPAV,ROADPAV+10)),BRICK,kd))
        up=np.where(road,0,12)[:,None].repeat(3,1)
        if dr:
            D=np.array(dr); P=T/Q+[x0+125,y0+125]; d=np.hypot(P[:,:,None,0]-D[:,0],P[:,:,None,1]-D[:,1])-D[:,2]; e=np.clip(d/.9,0,1).min(2)
            up=np.where(road[:,None],0,np.round(2+10*e)).astype(int)
        ai=(np.round(np.mod(ang[own],math.pi)/math.pi*64).astype(int)%64)
        STEP=[g for g in(Polygon(e[0]).buffer(.1) for e in GP.STEPS) if g.intersects(C)]      # courses of kerb one on the other
        for o_,cm,_ in GP.RAISED:                                # beds and lawns behind a low wall
            g=Polygon(o_)
            if g.intersects(C): c=T.mean(1)/Q+[x0+125,y0+125]; up[shapely.contains_xy(g,c[:,0],c[:,1])&~road]=cm
        V={};vs=[];idx=[]
        def vid(k):
            if k not in V: V[k]=len(vs); vs.append(k)
            return V[k]
        for t in range(len(T)):
            for j in range(3): idx.append(vid((int(T[t,j,0]),int(T[t,j,1]),int(kd[t]),int(up[t,j]),int(ai[t]),int(tint[own[t]]))))
        # vertical faces: kerb upstands and river banks
        E=collections.defaultdict(list)
        for t in range(len(T)):
            for j in range(3): a,b=tuple(T[t,j]),tuple(T[t,(j+1)%3]); E[(min(a,b),max(a,b))].append((t,j))
        kerb=[]; bank=[]; lim=125*Q-1                              # pairs of land vertices; the walls are raised at load time
        for (a,b),ts in E.items():
            if len(ts)==2:
                (t,j),(u,k)=ts
                if road[t]==road[u]:                         # the edge of a raised bed: a face down to the ground, behind the wall that stands there
                    f=up[t].min()-up[u].min()
                    if road[t] or abs(f)<30 and not(abs(f)>6 and any(shapely.contains_xy(g,*(T[t].mean(0)/Q+[x0+125,y0+125])) for g in STEP)): continue
                    if f<0: t,j=u,k
                    kerb+=[idx[3*t+j],idx[3*t+(j+1)%3]]; continue
                if road[t]: t,j=u,k                             # t is the raised side; its edge runs a->b anticlockwise, the road is on the right
                if up[t,j]+up[t,(j+1)%3]>0: kerb+=[idx[3*t+j],idx[3*t+(j+1)%3]]
            elif len(ts)==1:
                t,j=ts[0]; a,b=T[t,j],T[t,(j+1)%3]
                if (abs(a[0])>=lim and a[0]==b[0]) or (abs(a[1])>=lim and a[1]==b[1]) or deckf[own[t]]: continue
                bank+=[idx[3*t+j],idx[3*t+(j+1)%3]]
        return np.array(vs,int),np.array(idx,int),np.array(kerb,int),np.array(bank,int)
    def raster(s,faces,kind,dead,x0,y0):
        im=Image.new('L',(2000,2000),ROUGH); d=ImageDraw.Draw(im)          # drawn four times finer: outlines are a pixel fat, and kerbs must not swallow the gutter
        for i in np.argsort(-shapely.area(np.array(faces,object))):
            f=faces[i]; k=20 if dead[i] else SERVICE if kind[i]>=ROADSETT+10 else ROAD if kind[i]>=ROADSETT else TARMAC if kind[i]==SETTS else TOWN if kind[i]==MIXED else int(kind[i]); d.polygon([((x-x0)*8-.5,(y-y0)*8-.5) for x,y in f.exterior.coords],fill=k)
        a=np.array(im,np.uint8)[2::4,2::4]
        j,i=np.nonzero(~np.isin(a,(ROAD,SERVICE))); px,py=x0+(i+.5)/2,y0+(j+.5)/2             # a cell whose centre is on the carriageway is carriageway, whatever the drawing made of it (it leaves out a row here and there, and wheels felt a kerb)
        for k in(SERVICE,ROAD):
            g=[f for q,f in enumerate(faces) if not dead[q] and (kind[q]==k or kind[q]-(18 if k==ROAD else 28) in(0,1))]
            if g and len(i): U=shapely.union_all(g); shapely.prepare(U); m=shapely.contains_xy(U,px,py); a[j[m],i[m]]=k
        return a
    def fields(s,S,near,bi,x0,y0,SV):
        X,Y=x0-3,y0-3; n=1024
        def mask(g,n=n):
            im=Image.new('L',(n,n)); d=ImageDraw.Draw(im); k=n/256
            for p in polys(g):
                d.polygon([((x-X)*k-.5,(y-Y)*k-.5) for x,y in p.exterior.coords],fill=255)
                for h in p.interiors: d.polygon([((x-X)*k-.5,(y-Y)*k-.5) for x,y in h.coords],fill=0)
            return np.array(im)>127
        m=mask(S); sd=np.where(m,nd.distance_transform_edt(m)-.5,-(nd.distance_transform_edt(~m)-.5))/4 if m.any() and not m.all() else np.where(m,9,-9.)
        dn=lambda a:a.reshape(512,2,512,2).mean((1,3))
        Rr=np.clip(128+dn(sd)*16,0,255)
        # wheel tracks (lighter, polished) and the oil line between them (darker)
        tr=Image.new('L',(n,n)); oi=Image.new('L',(n,n)); dt,do=ImageDraw.Draw(tr),ImageDraw.Draw(oi)
        for i in near:
            t=s.links[i][1]; g=s.links[i][2]; hw=s.hw[i]; w=255 if hw in MAINHW else 130 if hw!='service' else 60
            for d in(1,-1):
                k,lw,_=split(t,d)
                for a in range(k):
                    o=laneoff(t,d,a)*d
                    for q,dd,v in((o-.9,dt,w),(o+.9,dt,w),(o,do,w)):
                        try: L=g.offset_curve(q,join_style='round') if abs(q)>.02 else g
                        except Exception: continue
                        for l in shapely.get_parts(L):
                            if len(l.coords)>1: dd.line([((x-X)*4,(y-Y)*4) for x,y in l.coords],fill=int(v),width=2 if dd is dt else 3,joint='curve')
        bl=lambda im,q:nd.gaussian_filter(np.array(im,float),q)
        a=np.clip(bl(tr,1.4)*1.7,0,255)/255; o=np.clip(bl(oi,2.)*1.6,0,255)/255
        Gg=np.clip(128+dn(a)*80-dn(o)*40,0,255)
        # leaves gather under trees and against edges; ground beside walls is darker
        tz=np.zeros((512,512)); k=s.trk.query_ball_point([x0+125,y0+125],190)
        for q in s.trees[k]:
            u,v=int((q[0]-X)*2),int((q[1]-Y)*2)
            if 0<=u<512 and 0<=v<512: tz[v,u]+=1
        yy,xx=np.mgrid[0:512,0:512]*.5; gx,gy=xx+X,yy+Y; wob=np.sin(gx*.71+1.3*np.sin(gy*.37))*np.sin(gy*.63+1.1*np.sin(gx*.29))+.5*np.sin(gx*1.9+gy*.8)*np.sin(gy*1.7-gx*.6)
        L=np.clip((nd.gaussian_filter(tz,6)*120+nd.gaussian_filter(tz,13)*330)*(1+.45*wob),0,1)
        Bb=np.clip(L*140,0,255)
        import ground_places as GP
        for l,w,e in GP.LEAVES:
            l=LineString(l)
            if l.distance(box(x0,y0,x0+250,y0+250))<e: Bb=np.maximum(Bb,255*np.clip((e-shapely.distance(l,shapely.points(gx,gy)))/(e-w),0,1)**1.5*(.85+.15*np.clip(wob,-1,1)))
        Rr=np.clip(Rr,0,255); im=np.stack([Rr,Gg,Bb],2).astype('u1'); f=io.BytesIO(); Image.fromarray(im).save(f,'WEBP',quality=86,method=6,use_sharp_yuv=True); return f.getvalue()
    def water(s,W,R,x0,y0):
        if R is None or R.is_empty or R.area<1: return np.zeros((0,3),int),np.zeros(0,int),(0.,0.)
        V={};vs=[];ix=[]; tiles=[box(x0+i*50,y0+j*50,x0+i*50+50,y0+j*50+50) for i in range(5) for j in range(5)]
        lv=sorted({round(float(v),2) for v in s.rl[s.rc.query(np.array([[x0+a,y0+b] for a in(0,125,250) for b in(0,125,250)]))[1]]}); lo,hi=lv[0],lv[-1]
        for t in tiles:
            for p in polys(R.simplify(.3).intersection(t)):
                for q in shapely.get_parts(shapely.constrained_delaunay_triangles(p)):
                    c=np.round((np.array(q.exterior.coords)[:3]-[x0+125,y0+125])*Q).astype(int)
                    if (c[1,0]-c[0,0])*(c[2,1]-c[0,1])-(c[1,1]-c[0,1])*(c[2,0]-c[0,0])<0: c=c[::-1]
                    for a in c:
                        l=s.rl[s.rc.query([a[0]/Q+x0+125,a[1]/Q+y0+125])[1]]; k=(int(a[0]),int(a[1]),int(hi>lo and l>(lo+hi)/2))
                        if k not in V: V[k]=len(vs); vs.append(k)
                        ix.append(V[k])
        return np.array(vs,int).reshape(-1,3),np.array(ix,int),(lo,hi)
def planes(a): a=np.asarray(a).astype('<u2').tobytes(); return a[0::2]+a[1::2]
def d16(a): q=np.diff(np.r_[0,np.clip(a,-32768,32767).astype(int)]); q=(q+32768)%65536-32768; return planes(((q<<1)^(q>>31))&0xffff)
def hw(ix):
    m=0;o=[]                                                # m = the next index not used yet; 0 means that one
    for i in np.asarray(ix,int).tolist(): assert i<=m; o.append(m-i); m+=i==m
    return planes(o)
def pack(r):
    (v,li,ki,bi),(wv,wi,(la,lb)),(dv,di),ras,web=r
    assert len(v)<65536 and len(dv)<65536
    h=struct.pack('<11I2f',0x32444E47,len(v),len(li),len(ki),len(bi),len(wv),len(wi),len(dv),len(di),len(web),0,la,lb)
    v=v.reshape(-1,6); wv=wv.reshape(-1,3); dv=np.asarray(dv).reshape(-1,8); u1=lambda a:np.clip(a,0,255).astype('u1').tobytes()
    return b''.join([h,d16(v[:,0]),d16(v[:,1]),*[u1(v[:,k]) for k in(2,3,4,5)],hw(li),d16(ki),d16(bi),d16(wv[:,0]),d16(wv[:,1]),u1(wv[:,2]),hw(wi),d16(dv[:,0]),d16(dv[:,1]),*[u1(dv[:,k]) for k in(2,3,4,5)],hw(di),ras.tobytes(),web])
_b=None
def work(k):
    global _b
    if _b is None: _b=Bake()
    t=time.time()
    try: r=_b.cell(*k); b=pack(r)
    except Exception as e:
        import traceback; traceback.print_exc(); return k,None,str(e)
    with gzip.GzipFile(os.path.join(OUT,'%d_%d.bin.gz'%k),'wb',9,mtime=0) as f: f.write(b)
    return k,os.path.getsize(os.path.join(OUT,'%d_%d.bin.gz'%k)),dict(v=len(r[0][0]),land=len(r[0][1])//3,kerb=len(r[0][2]),dec=len(r[2][1])//3,web=len(r[4]),t=round(time.time()-t,1))
if __name__=='__main__':
    a=sys.argv[1:]; j=2
    if '-j' in a: i=a.index('-j'); j=int(a[i+1]); del a[i:i+2]
    os.makedirs(OUT,exist_ok=True); w=load('data/routes.json.gz')
    rl={x['route']+'-'+x['dir']:LineString(xy(x['line'])) for x in w}
    def near(g,d): 
        g=g.buffer(d); X0,Y0,X1,Y1=g.bounds; P=shapely.prepared.prep(g); return [(i,k) for i in range(math.floor(X0/250),math.floor(X1/250)+1) for k in range(math.floor(Y0/250),math.floor(Y1/250)+1) if P.intersects(box(i*250,k*250,i*250+250,k*250+250))]
    from shapely.ops import substring
    first=near(substring(rl['R68-in'],5900,8600),260)
    if not a or a[0]=='all':
        ks=list(dict.fromkeys(first+near(shapely.union_all([rl['R68-in'].simplify(3),rl['R68-out'].simplify(3)]),280)+near(shapely.union_all([rl['33-in'].simplify(3),rl['33-out'].simplify(3)]),280)+near(shapely.union_all([x.simplify(3) for x in rl.values()]),280)))
    elif a[0]=='first': ks=first
    elif a[0].startswith('+'): ks=near(substring(rl[a[0][1:]],float(a[1]),float(a[2])),200)
    else: ks=[tuple(map(int,k.split('_'))) for k in a]
    print(len(ks),'cells'); tot=0
    if j<2: it=map(work,ks)
    else:
        import multiprocessing as mp; pool=mp.Pool(j); it=pool.imap_unordered(work,ks)
    def index(): json.dump(sorted(f[:-7] for f in os.listdir(OUT) if f.endswith('.bin.gz')),open(os.path.join(OUT,'index.json'),'w'),separators=(',',':'))
    for q,(k,n,i) in enumerate(it):
        tot+=n or 0; print(k,n,i,flush=True)
        if q%25==24: index()
    print('total',tot)
    from net_common import World
    json.dump([[round(q['x'],2),round(q['y'],2),round(q['h'],3),q['len'],q['wid'],q['lit'],q['sign']] for q in World().sv.isl]+[[x,y,h,0,0,0,k] for m in GPA.MINIS for x,y,h,k in m['sg']]+[[*m['post'],0,0,0,0,9] for m in GPA.MINIS if m.get('post')],open(os.path.join(OUT,'refuges.json'),'w'),separators=(',',':'))
    index()

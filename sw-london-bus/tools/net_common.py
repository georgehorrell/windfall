"""Shared loading, geometry and plotting for the net bake (tools/net_bake.py, tools/net_plot.py)."""
import json,gzip,math,os,collections
import numpy as np, shapely
from shapely.geometry import LineString,Point,Polygon,box
from shapely.strtree import STRtree
from PIL import Image,ImageDraw,ImageFont
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def load(p): return json.load(gzip.open(os.path.join(ROOT,p)))
def save(p,o):
    p=os.path.join(ROOT,p); os.makedirs(os.path.dirname(p),exist_ok=True)
    b=json.dumps(o,separators=(',',':'),ensure_ascii=False).encode()
    with gzip.GzipFile(p,'wb',9,mtime=0) as f: f.write(b)
    return os.path.getsize(p)
def xy(f): return np.asarray(f,float).reshape(-1,2)/10
def dm(v): return int(round(float(v)*10))
def gaussian(a):
    from scipy.ndimage import gaussian_filter1d; return gaussian_filter1d(a,2.5,axis=0,mode='nearest')
LANES={9948:{'lanes':'2'}}      # wrong in the map: Richmond Road at Dukes Avenue has a lane each way
class World:
    def __init__(w,fit=True):
        w._b=None
        r=load('data/roads.json.gz'); w.tags=r['tags']; w.links={l[0]:l for l in r['links']}
        for i,t in LANES.items(): l=w.links[i]; w.tags.append({**w.tags[l[3]],**t}); w.links[i]=[*l[:3],len(w.tags)-1,*l[4:]]
        w.routes={x['route']+'-'+x['dir']:x for x in load('data/routes.json.gz')}
        S=load('data/surface.json.gz')['polys']; w.spoly=[]; w.sgrade=[]; w.sband=[]
        for p in S:
            q=Polygon(xy(p[2]),[xy(h) for h in p[3:] if len(h)>=6])
            if not q.is_valid: q=q.buffer(0)
            w.spoly.append(q); w.sgrade.append(p[0]); w.sband.append(p[1])
        # the extract has no surface south of the river: give the synthetic links one
        w.nsyn=[len(w.spoly)]
        for l in w.links.values():
            if w.tags[l[3]].get('synthetic'): w.spoly.append(LineString(xy(l[4])).buffer(4.6 if 'Bridge' in w.tags[l[3]]['name'] else 4.2)); w.sgrade.append(0); w.sband.append(0)
        w.nsyn.append(len(w.spoly))
        # what photographs and surveys of the R68 add: parking bays, room round the refuges, the refuges themselves
        import net_kerbs; w.sv=net_kerbs.Survey(w.routes)
        w.extra()
        for g in w.sv.strips: w.spoly.append(g); w.sgrade.append(0); w.sband.append(0)
        if fit: w.fit(); import net_width; net_width.apply(w)     # kerbs measured on the air photo
        for m in net_kerbs.MINIS:                                 # measured there, so it stands against the fitted streets
            for q in m['more']: w.spoly.append(Polygon(q).buffer(0)); w.sgrade.append(0); w.sband.append(0)
        w.stree=STRtree(w.spoly)
    def extra(w):
        """roads south of the river at Hampton Court (net_molesey.py); distances of the survey still count along the line of data/routes.json.gz"""
        w.grass=[]
        if not os.path.exists(os.path.join(ROOT,'data/net_extra.json.gz')): return
        e=load('data/net_extra.json.gz'); k=len(w.tags); w.tags+=e['tags']
        for i in e['drop']: g=w.links.pop(i)
        for l in e['links']: w.links[l[0]]=[*l[:3],l[3]+k,*l[4:]]
        w.spoly=w.spoly[:w.nsyn[0]]+w.spoly[w.nsyn[1]:]; w.sgrade=w.sgrade[:w.nsyn[0]]+w.sgrade[w.nsyn[1]:]; w.sband=w.sband[:w.nsyn[0]]+w.sband[w.nsyn[1]:]
        w.grass=[Polygon(xy(g)).buffer(0) for g in e['grass']]; isl=shapely.union_all([g.buffer(.9) for g in w.grass])
        for l in e['links']:
            t=w.tags[w.links[l[0]][3]]
            if t.get('service')!='parking_aisle': w.spoly.append(LineString(xy(l[4])).buffer(width(t)/2,quad_segs=4).difference(isl)); w.sgrade.append(0); w.sband.append(9)
        for id,q in(('R68-in','start'),('R68-out','end')):
            r=dict(w.routes[id]); n=e[q]; K=r['links']; P=r['line']
            if q=='start':                                        # everything up to the end of the bridge is new
                j=next(i for i,z in enumerate(K) if z[1]==-9000001)+1; m=next(i for i in range(0,len(P),2) if P[i]==-8128 and P[i+1]==-28717); m0=n['links'][-1][0]+LineString(np.array(w.links[144991][4]).reshape(-1,2)).length; dl=m0-K[j][0]
                r['links']=n['links']+[[round(z[0]+dl),z[1]] for z in K[j:]]; r['line']=n['line']+P[m:]; a=LineString(xy(r['line'])); r['stops']=[[*z[:4],round(a.project(Point(z[2]/10,z[3]/10))*10) if i==0 else round(z[4]+dl)] for i,z in enumerate(r['stops'])]
            else:
                j=next(i for i,z in enumerate(K) if z[1]==215690); m=next(i for i in range(0,len(P),2) if P[i]==-8161 and P[i+1]==-28866); r['links']=K[:j]+[[K[j][0]+z[0],z[1]] for z in n['links']]; r['line']=P[:m]+n['line']; a=LineString(xy(r['line'])); z=r['stops'][-1]; r['stops']=r['stops'][:-1]+[[*z[:4],dm(min(a.length,K[j][0]/10+LineString(xy(n['line'])).project(Point(z[2]/10,z[3]/10))))]]
            w.routes[id]=r
    def fit(w):
        """streets laid between the walls that line them: data/net_fit.json, made by net_fit.py"""
        p=os.path.join(ROOT,'data/net_fit.json')
        for z in json.load(open(p)) if os.path.exists(p) else []:
            A,B=np.array(z['old']),np.array(z['line']); C=LineString(A); wd,w0=np.array(z['w']),np.array(z['w0']); u=np.linspace(0,C.length,len(A)); moved={}; ids=set(z['links'])
            at=lambda v:np.array([np.interp(v,u,B[:,0]),np.interp(v,u,B[:,1])])
            for i in z['links']:
                l=w.links[i]; a=xy(l[4]); s0,s1=C.project(Point(a[0])),C.project(Point(a[-1])); q=np.array([at(v) for v in np.linspace(s0,s1,max(2,int(abs(s1-s0)/4)+1))]); moved[l[1]],moved[l[2]]=q[0],q[-1]
                g=l[3]
                if z['width']: g=len(w.tags); w.tags.append({**{k:v for k,v in w.tags[l[3]].items() if k not in('lanes:forward','lanes:backward','turn:lanes')},'lanes':str(z['lanes']),'width':str(z['width'])})
                w.links[i]=[*l[:3],g,[dm(v) for c in q for v in c],*l[5:]]
            keep=[]
            for i,l in list(w.links.items()):
                if i in ids or not(l[1] in moved or l[2] in moved): continue
                a=xy(l[4]).copy(); a[0]=moved.get(l[1],a[0]); a[-1]=moved.get(l[2],a[-1]); w.links[i]=[*l[:4],[dm(v) for c in a for v in c],*l[5:]]; keep.append(LineString(a).buffer(width(w.tags[l[3]])/2,quad_segs=4))
            t=np.gradient(gaussian(B),axis=0); t/=np.hypot(*t.T)[:,None]; N=np.c_[-t[:,1],t[:,0]]; band=Polygon(np.r_[B+N*wd[:,None]/2,(B-N*wd[:,None]/2)[::-1]]).buffer(0)
            cut=C.buffer(w0.max()/2+1.5,cap_style=2).difference(shapely.union_all([band]+keep))
            for k,g in enumerate(w.spoly):
                if g.intersects(cut) and w.sgrade[k]==0: w.spoly[k]=g.difference(cut)
            w.spoly.append(band); w.sgrade.append(0); w.sband.append(0)
    def tag(w,i): return w.tags[w.links[abs(i)][3]]
    def surface(w,b):
        """union of the carriageway inside a bounding box, hairline gaps closed"""
        bb=box(*b); g=[w.spoly[i] for i in w.stree.query(bb)]
        def cut(x):
            try: return shapely.clip_by_rect(x,*b)
            except shapely.errors.GEOSException: return x.intersection(bb)      # a sliver at the edge
        g=[cut(x) for x in g if x.intersects(bb)]
        if not g: return Polygon()
        g=shapely.union_all([x if x.is_valid else x.buffer(0) for x in g],grid_size=.01).buffer(.12,quad_segs=2).buffer(-.12,quad_segs=2)
        return g.difference(w.sv.U) if g.intersects(w.sv.U) else g
    def buildings(w):
        if w._b is None:
            w._b=[]
            for c in load('data/buildings.json.gz')['cells'].values():
                for h in c:
                    for p in h:
                        if len(p)>9 and len(p[9])>=6 and p[0]<25:
                            q=Polygon(xy(p[9])); w._b.append(q if q.is_valid else q.buffer(0))
            w._b=outlines(w._b); w._b0=w._b; w._b=set_back(w._b); w.btree=STRtree(w._b)
        return w._b
def outlines(B):
    """whole buildings the map has in the wrong place (tools/survey/outline_moves.json: drop = a point in each old one, add = the new outlines)"""
    f=os.path.join(ROOT,'tools/survey/outline_moves.json')
    for m in json.load(open(f)) if os.path.exists(f) else []:
        n=len(B); D=[Point(p) for p in m['drop']]; B=[q for q in B if not any(q.distance(p)<.05 for p in D)]+[Polygon(q) for q in m['add']]
        if n+len(m['add'])-len(B)!=len(D): print('outlines: expected',len(D),'old buildings, found',n+len(m['add'])-len(B),m['why'])
    return B
def set_back(B):
    """fronts the map has in the wrong place, moved as tools/buildings_data.py moves them (tools/survey/front_moves.json: wall = both ends of the front, by = metres the real wall stands further back)"""
    f=os.path.join(ROOT,'tools/survey/front_moves.json')
    if not os.path.exists(f): return B
    B=list(B); T=STRtree(B)
    for m in json.load(open(f)):
        (ax,ay),(bx,by)=m['wall']; l=math.hypot(bx-ax,by-ay); ux,uy=(bx-ax)/l,(by-ay)/l; nx,ny=uy,-ux; d=m['by']; P=lambda t,o:(ax+ux*t+nx*o,ay+uy*t+ny*o); at=Point(m['at']); inn=Point(m['at'][0]-nx*.8,m['at'][1]-ny*.8); n=0
        for k in T.query(at.buffer(.4)):
            q=B[k]
            if q.distance(at)>.4 or not q.contains(inn): continue
            g=q.intersection(Polygon([P(-40,-d),P(l+40,-d),P(l+40,-90),P(-40,-90)])) if d>0 else q.union(Polygon([P(0,-.3),P(l,-.3),P(l,-d),P(0,-d)])).buffer(.03,join_style=2).buffer(-.03,join_style=2)
            if g.geom_type=='MultiPolygon': g=max(g.geoms,key=lambda k:k.area)
            if g.geom_type=='Polygon' and g.area>=.45*q.area: B[k]=g; n+=1
        if not n: print('front not moved',m['at'])
    return B
class Plot:
    """top-down picture, y up"""
    def __init__(p,x0,y0,x1,y1,px=1600):
        p.s=px/(x1-x0); p.b=(x0,y0,x1,y1); p.im=Image.new('RGB',(px,int((y1-y0)*p.s)),(222,226,214)); p.d=ImageDraw.Draw(p.im,'RGBA')
    def t(p,a): a=np.asarray(a,float).reshape(-1,2); return [((x-p.b[0])*p.s,(p.b[3]-y)*p.s) for x,y in a]
    def poly(p,g,fill,hole=(222,226,214)):
        for q in getattr(g,'geoms',[g]):
            if q.geom_type!='Polygon' or q.is_empty: continue
            p.d.polygon(p.t(q.exterior.coords),fill=fill)
            for h in q.interiors: p.d.polygon(p.t(h.coords),fill=hole)
    def line(p,a,c,w=1): p.d.line(p.t(a),fill=c,width=w)
    def dot(p,x,y,c,r=3):
        (u,v),=p.t([x,y]); p.d.ellipse((u-r,v-r,u+r,v+r),fill=c)
    def text(p,x,y,s,c=(0,0,0),sz=12):
        (u,v),=p.t([x,y]); p.d.text((u+4,v-6),str(s),fill=c,font=ImageFont.load_default(sz))
    def arrow(p,x,y,h,c,L=4):
        a=np.array([x,y]); f=np.array([math.cos(h),math.sin(h)]); n=np.array([-f[1],f[0]]); e=a+f*L
        p.line([a,e],c,2); p.line([e-f*L*.35+n*L*.2,e,e-f*L*.35-n*L*.2],c,2)

# ---- road cross-sections. The polygons in surface.json are the centrelines widened by these amounts.
LANEW={1:3.7,2:6.8,3:10.0,4:13.1,5:16.2,6:19.3}
DEFW={'primary':8.0,'trunk':8.0,'secondary':7.1,'tertiary':6.4,'unclassified':5.6,'residential':5.8,'living_street':4.8,'service':3.3,'pedestrian':4.0,'track':2.8,'primary_link':3.7,'trunk_link':3.7,'secondary_link':3.7,'tertiary_link':3.7}
def num(v):
    try: return float(str(v).split()[0])
    except Exception: return None
def width(t):
    w=num(t.get('width'))
    if w and 2.5<w<20: return w
    n=num(t.get('lanes'))
    if t.get('synthetic'): return 9.2 if 'Bridge' in t['name'] else 8.4
    if n: return LANEW.get(int(n),6.8)
    w=DEFW.get(t.get('highway'),5.6)
    if t.get('highway')=='living_street': w=4.0
    return max(2.8,w*.68) if oneway(t) and not t['highway'].endswith('link') else w
def oneway(t):
    """1 along the points, -1 against, 0 both"""
    if t.get('oneway')=='-1': return -1
    return 1 if t.get('oneway') in('yes','1','true') or t.get('junction') in('roundabout','circular') else 0
def split(t,d):
    """(lanes in direction d, lane width, lanes against): how the carriageway is shared out"""
    o=oneway(t); w=width(t); n=int(num(t.get('lanes')) or 0)
    if o: n=n or 1; return (n,w/n,0) if o==d else (0,0,n)
    f,b=int(num(t.get('lanes:forward')) or 0),int(num(t.get('lanes:backward')) or 0)
    if f and b: a,c=(f,b) if d>0 else (b,f); return a,w/(a+c),c
    n=n or 2
    if n<=1: return 1,w,1
    k=max(1,n//2); return k,min(3.6,w/n),k
def laneoff(t,d,k=0):
    """offset to the left of the centreline (looking in direction d) of lane k, 0 = nearside"""
    n,lw,_=split(t,d); w=width(t)
    if n==0: return 0.
    if not oneway(t) and num(t.get('lanes'))==1: return min(.5,w/2-1.5) if w>3.7 else 0.
    if n==1 and not oneway(t) and w<9: return min(w/2,3.6)/2          # keep to the crown of a wide road; the rest is kerbside space
    return w/2-lw*(k+.5)

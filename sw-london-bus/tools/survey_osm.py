"""Mapped facts along the R68 (150 m each side of both directions): what stands where in the real street, and how the game's signals and crossings differ.
  python3 tools/survey_osm.py fetch <raw dir>       needs pyarrow (pip install pyarrow in a venv); reads only the parts of the files that touch the route
  python3 tools/survey_osm.py overpass <raw dir>    optional extra detail (all tags), one small query at a time; stops at the first refusal
  python3 tools/survey_osm.py build <raw dir>       writes data/survey/osm_r68.json.gz and data/survey/net_diffs.json
Sources: OpenStreetMap (ODbL 1.0) as published by OpenStreetMap US "Layercake" and Overture Maps; National Heritage List for England points, Historic England (OGL v3).
Formats and id scheme: data/survey/README.md. The raw dir must be outside the repository."""
import sys,os,io,json,gzip,math,time,re,urllib.request,urllib.parse,urllib.error,collections
import numpy as np, shapely, shapely.ops
from shapely.geometry import LineString,Point,Polygon
from shapely.strtree import STRtree
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA='game-map-survey/1.0'
LAYERCAKE='https://data.openstreetmap.us/layercake/%s.parquet'; LC_LAYERS=['buildings','highways','addresses','pois']
OVERTURE='https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'; RELEASE='release/2026-12-16.0/'; OV_TYPES=['infrastructure','land','land_use','water']
OVERPASS='https://overpass.private.coffee/api/interpreter'
NHLE='https://services-eu1.arcgis.com/ZOdPfBS3aqqDYPUQ/arcgis/rest/services/National_Heritage_List_for_England_NHLE_v02_VIEW/FeatureServer/0'
WIDE=150; PIECE=900
load=lambda p:json.load(gzip.open(os.path.join(ROOT,p)))
O=json.load(open(os.path.join(ROOT,'data/terrain.json')))['origin']
ll=lambda x,y:(O['lat']+y/O['mPerDegLat'],O['lon']+x/O['mPerDegLon'])
def world(lon,lat): return (lon-O['lon'])*O['mPerDegLon'],(lat-O['lat'])*O['mPerDegLat']
dm=lambda v:int(round(float(v)*10))
def routes():
    r={x['dir']:LineString(np.array(x['line'],float).reshape(-1,2)/10) for x in load('data/routes.json.gz') if x['route']=='R68'}
    return r['in'],r['out']

# ---------------------------------------------------------------- fetch
def http(url,data=None,head=None,timeout=100):
    return urllib.request.urlopen(urllib.request.Request(url,data and urllib.parse.urlencode(data).encode(),{'User-Agent':UA,**(head or {})}),timeout=timeout)
class Remote(io.RawIOBase):
    """a file on a web server, read in ranges"""
    def __init__(s,u): s.u=u; s.p=0; s.size=int(urllib.request.urlopen(urllib.request.Request(u,method='HEAD',headers={'User-Agent':UA}),timeout=60).headers['Content-Length'])
    def readable(s): return True
    def seekable(s): return True
    def tell(s): return s.p
    def seek(s,o,w=0): s.p=[0,s.p,s.size][w]+o; return s.p
    def read(s,n=-1):
        n=s.size-s.p if n is None or n<0 else min(n,s.size-s.p)
        if n<=0: return b''
        b=http(s.u,head={'Range':f'bytes={s.p}-{s.p+n-1}'}).read(); assert len(b)==n; s.p+=n; return b
def grab(url,out,box):
    """rows of a GeoParquet file whose bbox touches box"""
    import pyarrow as pa,pyarrow.parquet as pq,pyarrow.compute as pc
    if os.path.exists(out) or os.path.exists(out+'.none'): return
    X0,Y0,X1,Y1=box; P=pq.ParquetFile(Remote(url),buffer_size=1<<20,pre_buffer=False); md=P.metadata; ix={md.schema.column(i).path:i for i in range(md.num_columns)}; T=[]
    for g in range(md.num_row_groups):
        st=lambda k:md.row_group(g).column(ix['bbox.'+k]).statistics
        if st('xmin') and not (st('xmin').min<=X1 and st('xmax').max>=X0 and st('ymin').min<=Y1 and st('ymax').max>=Y0): continue
        b=P.read_row_group(g,columns=['bbox']).column('bbox').combine_chunks(); F=lambda k:pc.struct_field(b,k)
        m=pc.and_(pc.and_(pc.less_equal(F('xmin'),X1),pc.greater_equal(F('xmax'),X0)),pc.and_(pc.less_equal(F('ymin'),Y1),pc.greater_equal(F('ymax'),Y0)))
        if pc.sum(m).as_py(): T.append(P.read_row_group(g).filter(m))
    if T: pq.write_table(pa.concat_tables(T),out)
    else: open(out+'.none','w').close()
    print(os.path.basename(out),sum(len(t) for t in T),flush=True)
def fetch(raw):
    import pyarrow.parquet as pq
    os.makedirs(raw+'/pq',exist_ok=True); I,Out=routes(); x0,y0,x1,y1=I.union(Out).buffer(WIDE+10).bounds
    a,b=ll(x0,y0),ll(x1,y1); box=(a[1],a[0],b[1],b[0])
    for l in LC_LAYERS: grab(LAYERCAKE%l,f'{raw}/pq/lc_{l}.parquet',box)
    for t in OV_TYPES:
        pre=f'{RELEASE}theme=base/type={t}/'; ls=http(OVERTURE+'?list-type=2&max-keys=1000&prefix='+urllib.parse.quote(pre)).read().decode()
        for k in re.findall(r'<Key>(.*?)</Key>',ls): grab(OVERTURE+k,f"{raw}/pq/ov_{t}_{k.split('/')[-1][5:10]}.parquet",box)
    p=raw+'/nhle.json'
    if not os.path.exists(p):
        d=http(NHLE+'/query',{'f':'geojson','where':'1=1','geometry':'%f,%f,%f,%f'%box,'geometryType':'esriGeometryEnvelope','inSR':4326,'outSR':4326,'outFields':'*'}).read()
        print('listed buildings',len(json.loads(d)['features'])); open(p,'wb').write(d)
    # one table: OSM id -> tags and shape. Overture keeps every original tag; Layercake keeps a fixed choice of them.
    M={}; zone=shapely.box(x0,y0,x1,y1)
    def put(i,tags,wkb):
        e=M.setdefault(i,[{},None]); e[0].update(tags)
        g=shapely.from_wkb(wkb); 
        if e[1] is None or ('Polygon' in g.geom_type): e[1]=shapely.to_wkb(g,hex=True)
    for f in sorted(os.listdir(raw+'/pq')):
        if not f.endswith('.parquet'): continue
        for r in pq.read_table(f'{raw}/pq/{f}').to_pylist():
            if f[:2]=='lc':
                t={k:v for k,v in r.items() if isinstance(v,str) and k!='type'}
                if r.get('name') and isinstance(r['name'],list): t['name']=r['name'][0]
                if r.get('cuisine'): t['cuisine']=';'.join(r['cuisine'])
                put(r['type'][0]+str(r['id']),t,r['geometry'])
            else:
                o=next((s for s in r['sources'] if s['dataset']=='OpenStreetMap' and s.get('record_id')),None)
                if o: 
                    t=dict(r['source_tags'] or [])
                    if (r.get('names') or {}).get('primary'): t['name']=r['names']['primary']
                    put(o['record_id'].split('@')[0],t,r['geometry'])
    with gzip.open(raw+'/merged.json.gz','wt') as f: json.dump(M,f)
    print('merged',len(M))
def overpass(raw):
    os.makedirs(raw,exist_ok=True); I,_=routes(); n=math.ceil(I.length/PIECE)
    for k in range(n):
        p=f'{raw}/in{k}.json'
        if os.path.exists(p): continue
        x0,y0,x1,y1=shapely.ops.substring(I,I.length*k/n,I.length*(k+1)/n).buffer(WIDE+6).bounds; bb='%.6f,%.6f,%.6f,%.6f'%(ll(x0,y0)+ll(x1,y1))
        q=f'[out:json][timeout:60][bbox:{bb}];(node(if:count_tags()>0);way;rel[type~"^(multipolygon|building)$"];);out body geom;'
        try: b=http(OVERPASS,{'data':q}).read()
        except urllib.error.HTTPError as e: raise SystemExit(f'refused with {e.code}, wait {e.headers.get("Retry-After")} s before asking again')
        if b[:1]!=b'{' or json.loads(b).get('remark'): raise SystemExit('server busy, try later')
        open(p,'wb').write(b); print(k,len(b),flush=True); time.sleep(20)

# ---------------------------------------------------------------- build
VEH={'trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','busway','trunk_link','primary_link','secondary_link','tertiary_link','motorway','motorway_link'}
AREA={'building','building:part','landuse','leisure','natural','amenity','shop','tourism','office','man_made','historic','parking','place','craft','public_transport','railway'}
TRADE={'restaurant','cafe','pub','bar','fast_food','bank','pharmacy','fuel','veterinary','dentist','doctors','clinic','bureau_de_change','nightclub','ice_cream','car_wash','car_rental','childcare','kindergarten','studio'}   # their real names are left out
LINE_NAT={'tree_row','coastline','cliff','ridge'}
def save(path,o,gz=True):
    p=os.path.join(ROOT,path); os.makedirs(os.path.dirname(p),exist_ok=True)
    b=json.dumps(o,separators=(',',':'),ensure_ascii=False).encode() if gz else json.dumps(o,indent=1,ensure_ascii=False).encode()
    if gz:
        with gzip.GzipFile(p,'wb',9,mtime=0) as f: f.write(b)
    else: open(p,'wb').write(b)
    print(path,os.path.getsize(p))
def geom(e):
    if e['type']=='node': return Point(world(e['lon'],e['lat']))
    pts=lambda g:[world(q['lon'],q['lat']) for q in g if q]
    t=e.get('tags',{})
    if e['type']=='way':
        p=pts(e.get('geometry',[]))
        if len(p)<2: return None
        ring=len(p)>3 and p[0]==p[-1]
        solid=ring and t.get('area')!='no' and ((AREA&t.keys() and t.get('natural') not in LINE_NAT) or t.get('area')=='yes' or t.get('barrier')=='block')
        g=Polygon(p) if solid else LineString(p)
    else:
        O_=[LineString(pts(m['geometry'])) for m in e['members'] if m['type']=='way' and m.get('role')!='inner' and len(m.get('geometry',[]))>1]
        N_=[LineString(pts(m['geometry'])) for m in e['members'] if m['type']=='way' and m.get('role')=='inner' and len(m.get('geometry',[]))>1]
        f=lambda L:shapely.union_all(list(shapely.ops.polygonize(shapely.ops.unary_union(L)))) if L else Polygon()
        g=f(O_).difference(f(N_))
    if not g.is_valid: g=shapely.make_valid(g)
    return None if g.is_empty else g
def shift(g): return shapely.transform(g,lambda c:np.c_[(c[:,0]-O['lon'])*O['mPerDegLon'],(c[:,1]-O['lat'])*O['mPerDegLat']])
def elements(raw,zone):
    """OSM id -> (tags, shape in the world frame)"""
    F={}; M=json.load(gzip.open(raw+'/merged.json.gz','rt'))
    for k,(t,h) in M.items():
        g=shift(shapely.from_wkb(h)); g=g if g.is_valid else shapely.make_valid(g)
        if g.intersects(zone): F[k]=(t,g)
    E={}
    for f in sorted(os.listdir(raw)):
        if not re.match(r'(in|out)\d+\.json$',f): continue
        for e in json.load(open(os.path.join(raw,f)))['elements']: E[e['type'][0]+str(e['id'])]=e
    for k,e in E.items():
        if e.get('tags') and (g:=geom(e)) is not None and g.intersects(zone): F[k]=({**F.get(k,({},))[0],**e['tags']},g)
    return F,sorted(k for k in E if k in F)
def flat(c): return [dm(v) for q in c for v in q[:2]]
def pieces(g,kind):
    """coordinate lists: lines, or polygons as [outer, holes...]"""
    out=[]
    for q in getattr(g,'geoms',[g]):
        if q.geom_type.startswith('Multi') or q.geom_type=='GeometryCollection': out+=pieces(q,kind)
        elif kind=='line' and q.geom_type=='LineString' and q.length>.3: out.append(flat(q.simplify(.1).coords))
        elif kind=='area' and q.geom_type=='Polygon' and q.area>1:
            q=q.simplify(.1); out.append([flat(r.coords[:-1]) for r in (q.exterior,*q.interiors)])
    return out
class Where:
    def __init__(w):
        w.I,w.O=routes(); w.zone=w.I.union(w.O).buffer(WIDE,quad_segs=6)
    def side(w,L,p):
        s=L.project(p); a=L.interpolate(max(0,s-1)); b=L.interpolate(min(L.length,s+1)); q=L.interpolate(s)
        c=(b.x-a.x)*(p.y-q.y)-(b.y-a.y)*(p.x-q.x); return s,math.copysign(q.distance(p),c)
    def __call__(w,g):
        """where along the ride: s (dm, inbound line) and off (dm, + = left of travel), measured to the nearest point of the thing"""
        p=g if g.geom_type=='Point' else shapely.ops.nearest_points(g,w.I)[0]
        s,d=w.side(w.I,p); r={'s':dm(s),'off':dm(d)}
        if abs(d)>WIDE: s,d=w.side(w.O,p); r={'s_out':dm(s),'off_out':dm(d)}
        return r
def head(L,s):
    a=L.interpolate(max(0,s-4)); b=L.interpolate(min(L.length,s+4)); return math.atan2(b.y-a.y,b.x-a.x)
def across(a,b): d=abs((a-b+math.pi/2)%math.pi-math.pi/2); return math.degrees(d)
pick=lambda t,*ks:{k:t[k] for k in ks if k in t}
def pre(t,*ps): return {k:v for k,v in t.items() if any(k==p or k.startswith(p+':') for p in ps)}
def crossing_kind(t):
    c,m,r=t.get('crossing',''),t.get('crossing:markings',''),t.get('crossing_ref','')
    if t.get('crossing:signals')=='yes' or 'traffic_signals' in c or r in('pelican','puffin','toucan','pegasus') : return 'signal'
    if c=='zebra' or r=='zebra' or 'zebra' in m: return 'zebra'
    if c in('unmarked','no','informal') or m=='no': return 'unmarked'
    if c in('uncontrolled','marked'): return 'marked'
    return 'unknown'
def game_buildings(zone):
    G={}
    for c,h in load('data/buildings.json.gz')['cells'].items():
        for i,parts in enumerate(h):
            q=[]
            for p in parts:
                if len(p[9])>=6:
                    r=Polygon(np.array(p[9],float).reshape(-1,2)/10); q.append(r if r.is_valid else r.buffer(0))
            u=shapely.union_all(q) if q else None
            if u is not None and u.intersects(zone): G[f'{c}:{i}']=u
    return G
def build(raw):
    W=Where(); F,full=elements(raw,W.zone); out=collections.defaultdict(list); T={k:v[0] for k,v in F.items()}; geo={k:v[1] for k,v in F.items()}
    G=game_buildings(W.zone); gk=list(G); gt=STRtree([G[k] for k in gk])
    # the roads a node sits on
    rk=[k for k in geo if T[k].get('highway') in VEH and 'Line' in geo[k].geom_type]; rt=STRtree([geo[k] for k in rk])
    class NW(dict):
        def __missing__(d,k): d[k]=[rk[j] for j in rt.query(geo[k].buffer(.3)) if geo[rk[j]].distance(geo[k])<.15]; return d[k]
    node_ways=NW()
    def add(layer,k,g,extra,shape=None):
        r={'id':k,**extra}
        if shape: 
            r[shape]=pieces(g.intersection(W.zone) if shape!='ring' else g,'line' if shape=='line' else 'area')
            if not r[shape]: return
        else: c=g if g.geom_type=='Point' else g.representative_point(); r['x'],r['y']=dm(c.x),dm(c.y)
        r.update(W(g)); out[layer].append(r); return r
    # buildings, and which of ours each one is
    B=[]
    for k,g in geo.items():
        t=T[k]
        if 'building' not in t or t['building']=='no' or 'Polygon' not in g.geom_type: continue
        m=[]
        for j in gt.query(g):
            a=G[gk[j]].intersection(g).area
            if a>.3*min(g.area,G[gk[j]].area): m.append([gk[j],round(a/G[gk[j]].area,2),round(a/g.area,2)])
        m.sort(key=lambda v:-v[1]*v[2])
        x={'game':m,'type':t['building'],**pick(t,'name','start_date','height','min_height','est_height','house','levels','material','listed_status','architect','ref:GB:nhle','HE_ref','wikidata'),**pre(t,'building','roof','addr'),}
        x.pop('building'); x={a:b for a,b in x.items() if a not in('addr:city','addr:country','addr:county')}
        if t['building'] in('retail','commercial') or t.keys()&{'shop','craft','office','brand'} or t.get('amenity') in TRADE: x.pop('name',None); x['trade']=True
        if t['building'] in('house','houseboat','detached','semidetached_house','terrace','residential','bungalow','yes') and not t.keys()&{'amenity','tourism','historic','leisure','wikidata'}: x.pop('name',None); x.pop('addr:housename',None)
        r=add('buildings',k,g,x,'ring')
        if r: B.append((g,r))
    bt=STRtree([b[0] for b in B])
    def inside(p,d=0):
        best=None
        for j in bt.query(p.buffer(d+.01)):
            q=B[j][0].distance(p)
            if q<=d and (best is None or q<best[0]): best=(q,j)
        return B[best[1]][1] if best else None
    def game_at(p,d=4):
        c=sorted((G[gk[j]].distance(p),gk[j]) for j in gt.query(p.buffer(d))); return c[0][1] if c and c[0][0]<=d else None
    at=lambda g:g if g.geom_type=='Point' else g.representative_point()
    def owner(g,d=4):
        p=at(g); b=inside(p,d); r={}
        if b: r['building']=b['id']
        q=game_at(p,d); 
        if q: r['game']=q
        return r
    for k,g in geo.items():
        t=T[k]; pt=g.geom_type=='Point'; am,hw,ba,na,le=(t.get(a) for a in('amenity','highway','barrier','natural','leisure'))
        if 'addr:housenumber' in t: add('addresses',k,at(g),{'number':t['addr:housenumber'],'street':t.get('addr:street') or t.get('addr:place'),**owner(g)})
        # who trades where: the category only, never the business name
        kind=next((a+'='+t[a] for a in('shop','craft','office','healthcare','tourism') if a in t),None)
        if am and am not in('parking','parking_space','parking_entrance','bench','waste_basket','bicycle_parking','post_box','telephone','shelter','recycling','grit_bin','charging_station','bicycle_rental','clock','vending_machine','fountain','drinking_water','motorcycle_parking','ferry_terminal','letter_box','hunting_stand','boat_storage'): kind='amenity='+am
        if le in('fitness_centre','sports_centre','dance','amusement_arcade','bowling_alley'): kind=kind or 'leisure='+le
        if kind and t.get('tourism') not in('information','artwork','viewpoint','attraction') : add('places',k,at(g),{'kind':kind,**pick(t,'cuisine','level','building:levels','outdoor_seating','disused','microbrewery'),**owner(g)})
        dis=[a for a in t if re.match(r'(disused|was|abandoned):(shop|amenity)$',a)]
        if dis and not kind: add('places',k,at(g),{'kind':dis[0]+'='+t[dis[0]],'closed':True,**owner(g)})
        if hw=='crossing' or (pt and t.get('railway') in('crossing','level_crossing')):
            ws=[T[w] for w in node_ways[k]] if pt else []
            if pt: add('crossings',k,g,{'kind':crossing_kind(t),'road':sorted({w.get('name','') for w in ws}-{''}),'way':sorted({w['highway'] for w in ws}),**pre(t,'crossing','crossing_ref','tactile_paving','kerb','button_operated','traffic_signals','segregated','bicycle','flashing_lights')})
        elif hw=='traffic_signals' : add('signals',k,g,{'road':sorted({T[w].get('name','') for w in node_ways[k]}-{''}),'arms':len(node_ways[k]),**pre(t,'traffic_signals','crossing','crossing_ref','direction','button_operated')})
        if hw=='bus_stop' or (t.get('public_transport')=='platform' and t.get('bus')=='yes'):
            add('stops',k,g if pt else at(g),{'name':t.get('name'),**pick(t,'shelter','bench','bin','lit','kerb','tactile_paving','passenger_information_display','departures_board','naptan:AtcoCode','naptan:Bearing','route_ref','covered','surface'),'letter':t.get('local_ref') or t.get('ref')})
        if am in('bench','waste_basket','bicycle_parking','post_box','telephone','shelter','recycling','grit_bin','charging_station','bicycle_rental','clock','vending_machine','fountain','drinking_water','motorcycle_parking') or t.get('man_made') in('street_cabinet','telephone_box','surveillance','flagpole','mast','planter','monitoring_station','bollard') or hw in('street_lamp','speed_camera','milestone') or t.get('historic') in('milestone','memorial','monument','boundary_stone','war_memorial') or t.get('advertising') or t.get('tourism') in('information','artwork') or (pt and ba in('bollard','cycle_barrier','block','planter','kissing_gate','turnstile','height_restrictor','log')) or t.get('street_cabinet') or t.get('emergency') in('fire_hydrant','defibrillator') or 'traffic_sign' in t:
            kd=am if am in('bench','waste_basket','bicycle_parking','post_box','telephone','shelter','recycling','grit_bin','charging_station','bicycle_rental','clock','vending_machine','fountain','drinking_water','motorcycle_parking') else (t.get('man_made') if t.get('man_made') in('street_cabinet','telephone_box','surveillance','flagpole','mast','planter','monitoring_station','bollard') else None) or (hw if hw in('street_lamp','speed_camera','milestone') else None) or t.get('historic') or ('advertising' if t.get('advertising') else None) or t.get('tourism') or (ba if pt else None) or ('street_cabinet' if t.get('street_cabinet') else None) or t.get('emergency') or 'traffic_sign'
            add('furniture',k,at(g),{'kind':kd,**pick(t,'backrest','seats','material','colour','direction','capacity','covered','shelter_type','booth','post_box:type','royal_cypher','street_cabinet','utility','lamp_type','lamp_mount','support','height','bicycle_parking','bollard','advertising','memorial','traffic_sign','artwork_type','information','armrest','inscription')})
        if pt and na=='tree': add('trees',k,g,pick(t,'genus','species','species:en','taxon','leaf_type','leaf_cycle','height','diameter_crown','circumference','denotation'))
        if na=='tree_row': add('tree_rows',k,g,pick(t,'genus','species','leaf_type','height'),'line')
        if ba and not (pt and ba in('bollard','cycle_barrier','block','planter','kissing_gate','turnstile','height_restrictor','log')):
            q=pick(t,'height','material','colour','fence_type','wall','access','width','surface','kerb'); q['kind']=ba
            if pt: add('gates',k,g,q)
            else: add('barriers',k,g if g.geom_type=='LineString' else g.boundary,q,'line')
        elif not pt and (t.get('wall') or t.get('fence_type')) and 'building' not in t: add('barriers',k,g if 'Line' in g.geom_type else g.boundary,{'kind':'wall' if t.get('wall') else 'fence',**pick(t,'wall','fence_type')},'line')
        if hw in VEH and 'Line' in g.geom_type: add('roads',k,g,{'class':hw,**pick(t,'name','ref','lanes','lanes:forward','lanes:backward','oneway','width','est_width','surface','smoothness','lit','maxspeed','maxweight','maxheight','bridge','tunnel','layer','junction','lane_markings','centre_line','service','access','dual_carriageway','incline'),**pre(t,'sidewalk','parking','cycleway','turn','busway','bus','psv','kerb','verge','shoulder','overtaking','restriction')},'line')
        elif hw in('footway','path','cycleway','pedestrian','steps','bridleway','track','corridor'): 
            if 'Line' in g.geom_type: add('paths',k,g,{'class':hw,**pick(t,'footway','surface','width','lit','segregated','bicycle','foot','bridge','tunnel','handrail','step_count','incline','cycleway','crossing','crossing:markings','name','access')},'line')
            else: add('areas',k,g,{'kind':'highway='+hw,**pick(t,'surface','name')},'poly')
        if pt and (hw in('give_way','stop','mini_roundabout','turning_circle','motorway_junction','passing_place') or 'traffic_calming' in t or (hw!='crossing' and (t.get('barrier')=='kerb' or 'kerb' in t))): add('road_nodes',k,g,{'kind':hw if hw in('give_way','stop','mini_roundabout','turning_circle','passing_place') else 'calming='+t['traffic_calming'] if 'traffic_calming' in t else 'kerb',**pick(t,'direction','kerb','tactile_paving','surface','kerb:height')})
        if not pt and 'traffic_calming' in t and 'Polygon' in g.geom_type: add('areas',k,g,{'kind':'calming='+t['traffic_calming']},'poly')
        if am in('parking','parking_space','motorcycle_parking') or 'restriction' in t and hw not in VEH: add('parking',k,g,{'kind':t.get('parking') or am or 'restriction',**pick(t,'capacity','access','surface','orientation','fee','maxstay','opening_hours','restriction','restriction:conditional','parking_space')},'poly' if 'Polygon' in g.geom_type else None if pt else 'line')
        if 'Polygon' in g.geom_type and ('building' not in t):
            kd=next((a+'='+t[a] for a in('leisure','landuse','natural','area:highway','amenity','man_made','historic','railway','place','golf','tourism') if a in t),None)
            if kd and am not in('parking','parking_space'): add('areas',k,g,{'kind':kd,**pick(t,'surface','sport','leaf_type','grass','barrier','fence_type','water','access','garden:type',*(['name'] if (le or na or t.get('landuse') in('cemetery','recreation_ground','religious','village_green','allotments')) else []))},'poly')
        if ('bridge' in t or t.get('man_made')=='bridge') and not pt: add('bridges',k,g,{**pick(t,'name','bridge','layer','highway','railway','material','start_date','man_made','bridge:structure','width','maxheight','listed_status','ref:GB:nhle','HE_ref')},'line' if 'Line' in g.geom_type else 'poly')
        if ('railway' in t and t['railway'] in('rail','platform','subway')) and 'Line' in g.geom_type: add('railways',k,g,pick(t,'railway','layer','bridge','tunnel','cutting','embankment'),'line')
        if 'waterway' in t and 'Line' in g.geom_type: add('water',k,g,pick(t,'waterway','name','tunnel','width','layer'),'line')
    # stops of the route <-> mapped stop posts
    R={x['dir']:x for x in load('data/routes.json.gz') if x['route']=='R68'}
    for d,x in R.items():
        for i,(n,l,sx,sy,_) in enumerate(x['stops']):
            # a post with the right name and letter wins over a nearer one; anything else must be within 60 m
            c=sorted((math.hypot(o['x']-sx,o['y']-sy)*(.3 if o['letter']==l and o['name'] and o['name'][:6]==n[:6] else 1),j) for j,o in enumerate(out['stops']))
            if c and c[0][0]<600: out['stops'][c[0][1]].setdefault('r68',[]).append([d,i])
    # listed buildings
    lst=json.load(open(os.path.join(raw,'nhle.json')))['features']; seen=set()
    for f in lst:
        p=f['properties']; c=f['geometry']['coordinates']; c=c[0] if isinstance(c[0],list) else c; g=Point(world(*c[:2]))
        if not W.zone.contains(g) or p['ListEntry'] in seen: continue
        seen.add(p['ListEntry']); ref=str(p['ListEntry'])
        b=next((r for _,r in B if ref in str(r.get('ref:GB:nhle') or r.get('HE_ref') or '')),None); how='osm_ref'
        if not b: b=inside(g,0); how='contains'
        if not b: b=inside(g,9); how='near'
        q={'grade':p['Grade'],'name':p['Name'],'listed':time.strftime('%Y-%m-%d',time.gmtime(p['ListDate']/1000)) if p.get('ListDate') else None,'url':p.get('hyperlink') or 'https://historicengland.org.uk/listing/the-list/list-entry/'+ref}
        if b: q.update(building=b['id'],match=how); b.setdefault('nhle',[]).append(p['ListEntry'])
        gm=(b and b['game'] and b['game'][0][0]) or game_at(g,3)
        if gm: q['game']=gm
        add('listed',ref,g,q)
    # by our own building ids
    back=collections.defaultdict(dict)
    for r in out['buildings']:
        for g,a,b in r['game']: back[g].setdefault('osm',[]).append(r['id'])
    for lay in('addresses','places','listed'):
        for r in out[lay]:
            if 'game' in r: back[r['game']].setdefault(lay,[]).append(r['id'])
    for k,v in back.items(): v.update(W(G[k]))
    counts={k:len(v) for k,v in sorted(out.items())}; counts['game_buildings_in_corridor']=len(G); counts['game_buildings_matched']=sum('osm' in v for v in back.values())
    for v in out.values(): v.sort(key=lambda r:(r.get('s',10**9),r['id']))
    save('data/survey/osm_r68.json.gz',{'units':'dm','route':'R68','corridor_m':WIDE,'osm_base':'2026-12 (Layercake 13 Dec, Overture 2026-12-16 from the planet of 29 Nov, Overpass 29 Dec for s 0 to 3450 m)','licence':'OpenStreetMap contributors, ODbL 1.0; listed: Historic England, OGL v3','counts':counts,'by_game_building':dict(sorted(back.items())),**{k:out[k] for k in sorted(out)}})
    for k,v in counts.items(): print(f'{v:6} {k}')
    diffs(W,T,geo,node_ways,out)

# ---------------------------------------------------------------- the game's signals and crossings against the mapped ones
NEAR=30     # m: how far from the ride a crossing or signal is compared (takes in the side arms of junctions)
def diffs(W,T,geo,node_ways,out):
    ix=load('game/data/net/index.json.gz'); dr=load('game/data/drives.json.gz'); L={'in':W.I,'out':W.O}
    D={d:LineString(np.array(dr['R68-'+d]['line'],float).reshape(-1,2)/10) for d in L}
    def spot(x,y):
        p=Point(x,y); r={'x':round(x,1),'y':round(y,1),'s':round(W.I.project(p),1)}
        for d in L:
            if D[d].distance(p)<NEAR: r['drive_'+d]=round(D[d].project(p),1)
        return r
    def rides(p,h):
        """directions in which the bus drives over this point along a road of heading h"""
        return [d for d in L if L[d].distance(p)<12 and across(head(L[d],L[d].project(p)),h)<35]
    def nearline(p): return min(l.distance(p) for l in L.values())
    # real crossings on roads
    real=[]
    for r in out['crossings']:
        p=geo[r['id']]; ws=[w for w in node_ways[r['id']] if T[w]['highway']!='service']
        if not ws or nearline(p)>NEAR: continue
        hs=[head(geo[w],geo[w].project(p)) for w in ws]; on=sorted({d for h in hs for d in rides(p,h)})
        real.append(dict(id=[r['id']],p=p,h=hs[0],kind=r['kind'],on=on,road='/'.join(r['road']),tags={k:v for k,v in T[r['id']].items() if k.startswith('crossing') or k in('tactile_paving','traffic_signals','button_operated')}))
    # one crossing in two halves (an island, or a road mapped as two carriageways) counts once
    def along(a,b,h): return abs((a.x-b.x)*math.cos(h)+(a.y-b.y)*math.sin(h))
    half=[]
    for c in real:
        m=next((q for q in half if q['kind']==c['kind'] and q['p'].distance(c['p'])<15 and along(q['p'],c['p'],c['h'])<4.5 and across(q['h'],c['h'])<35),None)
        if m: m['p']=Point((m['p'].x+c['p'].x)/2,(m['p'].y+c['p'].y)/2); m['id']+=c['id']; m['on']=sorted({*m['on'],*c['on']}); m['road']=m['road'] or c['road']
        else: half.append(c)
    real=half
    game=[]
    for i,(x,y,h,wid,ln,sg,sid) in enumerate(ix['crossings']):
        p=Point(x,y)
        if nearline(p)<=NEAR: game.append(dict(i=i,p=p,h=h,kind='signal' if sg else 'zebra',sid=sid,on=[d for d in L if any(c[1]==i for c in ix['routes']['R68-'+d]['cross'])]))
    # real signal sites: signal heads mapped on roads plus signalled crossings, within 35 m of each other
    heads=[]
    for r in out['signals']:
        p=geo[r['id']]; ws=[w for w in node_ways[r['id']] if T[w]['highway']!='service']; t=T[r['id']]
        if p.geom_type!='Point' or nearline(p)>NEAR+15: continue
        hs=[head(geo[w],geo[w].project(p)) for w in ws]
        heads.append((r['id'],p,'crossing' if t.get('crossing','no')!='no' or t.get('crossing_ref') else 'head',bool([d for h in hs for d in rides(p,h)]),'/'.join(r['road']),hs))
    heads+=[(k,geo[k],'crossing',bool(c['on']),c['road'],[c['h']]) for c in real if c['kind']=='signal' for k in c['id']]
    # places where three or more road arms meet
    ends=collections.Counter()
    for k,g in geo.items():
        if T[k].get('highway') in VEH-{'service'} and g.geom_type=='LineString':
            cs=[(round(x,1),round(y,1)) for x,y in g.coords]
            for n,c in enumerate(cs): ends[c]+=1 if n in(0,len(cs)-1) else 2
    J=STRtree(js:=[Point(c) for c,n in ends.items() if n>=3])
    sites=[]; left=set(range(len(heads)))
    while left:
        st=[left.pop()]; grp=[]
        while st:
            a=st.pop(); grp.append(a); near=[b for b in left if heads[b][1].distance(heads[a][1])<35]; left-=set(near); st+=near
        H=[heads[a] for a in grp]; c=shapely.MultiPoint([h[1] for h in H]).centroid
        # a junction has signals on roads that meet at an angle, or crossings on both sides of a side road; a pelican with its own stop-line heads is not one
        cr=[h for h in H if h[2]=='crossing']; hh=[q for h in H for q in h[5]]; arms=any(len(J.query(h[1].buffer(28),'intersects')) for h in H)
        turn=any(across(a,b)>35 for a in hh for b in hh) or not cr or any(along(a[1],b[1],a[5][0])>12 for a in cr for b in cr if a[5])
        sites.append(dict(p=c,nodes=sorted(h[0] for h in H),pts=[h[1] for h in H],kind='junction' if arms and turn else 'crossing',on=any(h[3] for h in H),road=' / '.join(sorted({h[4] for h in H}-{''}))))
    gs={}
    for d in L:
        for s,i,g in ix['routes']['R68-'+d]['sig']: gs.setdefault(i,set()).add(d)
    R=[]; n=collections.Counter()
    def rec(kind,p,**k): n[kind]+=1; R.append({'type':kind,**spot(p.x,p.y),**k})
    # signals, best pairs first
    pairs=sorted((min(q.distance(Point(ix['signals'][i][1:3])) for q in s['pts']+[s['p']]),i,j) for i in gs for j,s in enumerate(sites)); ga={}; ra={}
    for d,i,j in pairs:
        if d>45: break
        if i in ga or (j in ra and d>20): continue
        ga[i]=j; ra.setdefault(j,[]).append(i)
    for i in sorted(gs):
        nm,x,y,kd=ix['signals'][i][:4]; p=Point(x,y); base=dict(game_signal=i,game_name=nm,dirs=sorted(gs[i]))
        if i not in ga: rec('signal_not_in_reality',p,**base,game_kind=kd); continue
        s=sites[ga[i]]; o=dict(osm=s['nodes'],road=s['road']); n['signals_matched']+=1
        if (kd=='junction')!=(s['kind']=='junction'): rec('signal_wrong_kind',p,**base,game_kind=kd,real_kind=s['kind'],**o)
        elif kd!='junction' and s['p'].distance(p)>8: rec('signal_displaced',p,**base,real_x=round(s['p'].x,1),real_y=round(s['p'].y,1),shift=round(s['p'].distance(p),1),**o)
    for j,s in enumerate(sites):
        if s['on'] and j not in ra: rec('signal_missing_in_game',s['p'],real_kind=s['kind'],road=s['road'],osm=s['nodes'])
        elif j in ra and len(ra[j])>1: rec('signals_split_in_game',s['p'],game_signals=ra[j],osm=s['nodes'],road=s['road'])
    # crossings: pairs on roads running the same way
    formal={'zebra','signal','marked','unknown'}
    pairs=sorted((a['p'].distance(b['p'])+(0 if b['kind'] in formal else 6),i,j) for i,a in enumerate(game) for j,b in enumerate(real) if across(a['h'],b['h'])<40 and a['p'].distance(b['p'])<(32 if b['kind']==a['kind'] else 16)); gu={}; ru={}
    for d,i,j in pairs:
        if i in gu or j in ru: continue
        gu[i]=j; ru[j]=i
    for i,a in enumerate(game):
        base=dict(game_crossing=a['i'],on_route=bool(a['on']),dirs=a['on'],game_kind=a['kind'])
        if i not in gu: rec('crossing_not_in_reality',a['p'],**base); continue
        b=real[gu[i]]; q=dict(real_kind=b['kind'],osm=b['id'],road=b['road'],tags=b['tags'],real_x=round(b['p'].x,1),real_y=round(b['p'].y,1),shift=round(along(a['p'],b['p'],b['h']),1)); n['crossings_matched']+=1
        if b['kind'] in('marked','unknown'): q['sure']=False
        if b['kind']=='marked' and a['kind']=='zebra' or b['kind']=='unknown': same=True
        else: same=a['kind']==b['kind']
        if not same: rec('crossing_wrong_kind',a['p'],**base,**q)
        elif q['shift']>4: rec('crossing_displaced',a['p'],**base,**q)
    for j,b in enumerate(real):
        if j not in ru and b['kind'] in formal: rec('crossing_missing_in_game',b['p'],real_kind=b['kind'],on_route=bool(b['on']),dirs=b['on'],osm=b['id'],road=b['road'],tags=b['tags'],**({'sure':False} if b['kind'] in('marked','unknown') else {}))
        elif j not in ru and b['on']: rec('informal_crossing_missing_in_game',b['p'],real_kind='unmarked',on_route=True,dirs=b['on'],osm=b['id'],road=b['road'],tags=b['tags'])
    R.sort(key=lambda r:(r['s'],r['type']))
    save('data/survey/net_diffs.json',{'units':'m','note':'s = data/routes.json.gz R68 inbound line; drive_in, drive_out = game/data/drives.json.gz lines (the s the game shows). Game ids are positions in game/data/net/index.json.gz. See README.md.',
        'compared':{'game_signals':len(gs),'real_signal_sites_on_route':sum(s['on'] for s in sites),'game_crossings':len(game),'real_crossings':len(real)},'counts':dict(sorted(n.items())),
        'counts_first_stretch':dict(sorted(collections.Counter(r['type'] for r in R if 5000<=r['s']<=8800).items())),'items':R},False)
    print(dict(n)); return sites

if __name__=='__main__': dict(fetch=fetch,overpass=overpass,build=build)[sys.argv[1]](sys.argv[2])

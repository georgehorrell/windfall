"""Greens, woods, pitches and gardens along the 33 in Barnes, from the map: python3 tools/ground_barnes.py DIR     DIR = Overture land_*.parquet, land_use_*.parquet, water_*.parquet for that box (needs pyarrow)
Writes tools/ground_barnes.json: {"parks": [[kind, outline]], "areas": [[ground kind, outline]]} in dm, read by ground_bake.py. (c) OpenStreetMap contributors, ODbL 1.0, through Overture Maps 2026-12-16."""
import sys,os,json,glob,gzip,numpy as np,shapely,shapely.ops,pyarrow.parquet as pq
from shapely.geometry import LineString
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); o=json.load(open(R+'/data/terrain.json'))['origin']
W=lambda g:shapely.transform(g,lambda p:np.c_[(p[:,0]-o['lon'])*o['mPerDegLon'],(p[:,1]-o['lat'])*o['mPerDegLat']])
D=json.load(gzip.open(R+'/game/data/drives.json.gz')); l=shapely.ops.substring(LineString(np.array(D['33-in']['line'],float).reshape(-1,2)/10),0,2700); z=l.buffer(300)
PARK={'park':'park','nature_reserve':'park','recreation_ground':'lawn'}
AREA={'grass':'LAWN','garden':'LAWN','pitch':'LAWN','grave_yard':'LAWN','cemetery':'LAWN','wood':'ROUGH','allotments':'SOIL','scrub':'SOIL','flowerbed':'SOIL','playground':'TARMAC'}
parks,areas=[],[]; wet=[]
for f in sorted(glob.glob(sys.argv[1]+'/*.parquet')):
    T=pq.read_table(f); G=W(shapely.from_wkb(T.column('geometry').to_pylist()))
    for g,c in zip(G,T.column('class').to_pylist()):
        if g.geom_type not in('Polygon','MultiPolygon') or not z.intersects(g) or g.area>2e6: continue
        if 'water_' in f: wet.append((round(g.distance(l)),round(g.area))); continue
        for q in getattr(g.intersection(z.buffer(200)),'geoms',[g.intersection(z.buffer(200))]):
            if q.geom_type!='Polygon' or q.area<12: continue
            p=[int(round(v*10)) for v in np.array(q.simplify(.2).exterior.coords)[:-1].ravel()]
            if c in PARK: parks.append((q.area,[PARK[c],p]))
            elif c in AREA: areas.append((q.area,[AREA[c],p]))
# shops, the church front, the garage and the pub stand on paving that runs from the footway to the wall: everything between their front and the road
pav=[]; at=[(6710,6074,'FLAGS'),(6341,5071,'TARMAC'),(6333,5055,'FLAGS')]
P={}
for b in json.load(gzip.open(R+'/tools/survey/lidar_barnes.json.gz'))['missing']:
    q=shapely.Polygon(np.array(b['parts'][0][9],float).reshape(-1,2)/10).buffer(0); c=q.centroid; k=next((k for x,y,k in at if np.hypot(c.x-x,c.y-y)<6),'FLAGS' if b.get('shop') else None)
    if k is None or q.distance(l)>32: continue
    pts=[l.interpolate(l.project(shapely.Point(v))) for v in q.exterior.coords]; m=np.mean([[a.x,a.y] for a in pts],0); near=[a for a in pts if np.hypot(a.x-m[0],a.y-m[1])<30]
    P.setdefault(k,[]).append(shapely.MultiPoint([*near,*map(shapely.Point,q.exterior.coords)]).convex_hull)
for k,v in P.items():
    u=shapely.union_all(v).buffer(1.2,join_style='mitre').buffer(-1.2,join_style='mitre')
    for q in getattr(u,'geoms',[u]): e=l.project(q.centroid); a,b=l.interpolate(max(0,e-3)),l.interpolate(e+3); pav.append([k,round(float(np.arctan2(b.y-a.y,b.x-a.x)),3),[int(round(x*10)) for x in np.array(q.simplify(.1).exterior.coords)[:-1].ravel()]]); print('paved',k,round(q.area),[round(x) for x in q.centroid.coords[0]])
S=lambda v:[b for _,b in sorted(v,key=lambda a:-a[0])]
json.dump({'parks':S(parks),'areas':S(areas),'paved':pav},open(R+'/tools/ground_barnes.json','w'),separators=(',',':')); print(len(parks),len(areas),'water: distance from the route, m2',sorted(wet)[:5])

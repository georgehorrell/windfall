"""Greens, woods, pitches and gardens beside other routes, from the map: python3 tools/ground_greens.py DIR     DIR = Overture land_*.parquet, land_use_*.parquet for the box (needs pyarrow)
Writes tools/ground_greens.json: {"areas": [[ground kind, outline]] in dm, "deep": [outlines within which houses stand far back behind front gardens]}, read by ground_bake.py. (c) OpenStreetMap contributors, ODbL 1.0, through Overture Maps 2026-12-16."""
import sys,os,json,glob,gzip,numpy as np,shapely,shapely.ops,pyarrow.parquet as pq
from shapely.geometry import LineString
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); o=json.load(open(R+'/data/terrain.json'))['origin']
W=lambda g:shapely.transform(g,lambda p:np.c_[(p[:,0]-o['lon'])*o['mPerDegLon'],(p[:,1]-o['lat'])*o['mPerDegLat']])
D=json.load(gzip.open(R+'/game/data/drives.json.gz')); P=lambda k:LineString(np.array(D[k]['line'],float).reshape(-1,2)/10)
PART=[('285-in',880,3120),('285-in',6320,8531)]                    # the stretches the R68 and 33 do not share
Z=[shapely.ops.substring(P(k),a,b) for k,a,b in PART]; own=shapely.union_all([P(k) for k in('R68-in','R68-out','33-in','33-out')]).buffer(70)
z=shapely.union_all(Z).buffer(180).difference(own); DM=lambda q:[int(round(v*10)) for v in np.array(q.simplify(.2).exterior.coords)[:-1].ravel()]; parts=lambda g:[q for q in getattr(g,'geoms',[g]) if q.geom_type=='Polygon']
AREA={'park':'LAWN','recreation_ground':'LAWN','grass':'LAWN','garden':'LAWN','pitch':'LAWN','grave_yard':'LAWN','cemetery':'LAWN','wood':'ROUGH','scrub':'ROUGH','allotments':'SOIL','flowerbed':'SOIL','playground':'TARMAC'}
out=[]
for f in sorted(glob.glob(sys.argv[1]+'/land*.parquet')):
    T=pq.read_table(f); G=W(shapely.from_wkb(T.column('geometry').to_pylist()))
    for g,c in zip(G,T.column('class').to_pylist()):
        if c in AREA and g.geom_type in('Polygon','MultiPolygon') and z.intersects(g): out+=[(q.area,[AREA[c],DM(q)]) for q in parts(g.buffer(0).intersection(z)) if q.area>12]
out.sort(key=lambda a:-a[0]); deep=[DM(q) for q in parts(shapely.union_all([q.buffer(45) for q in Z]).difference(own))]
json.dump({'areas':[b for _,b in out],'deep':deep},open(R+'/tools/ground_greens.json','w'),separators=(',',':')); print(len(out),'areas',len(deep),'zones')

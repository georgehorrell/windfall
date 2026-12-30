"""python3 tools/ground_fronts.py pois.parquet buildings.parquet : which buildings have paving in front, not a garden. Shops, pubs, banks, offices: slabs. Garages, fire stations, hospitals, works: tarmac.
Input: OpenStreetMap by layers (points of interest and buildings, needs pyarrow); output data/ground_fronts.json.gz: [x, y, 0 slabs / 1 tarmac / 2 offices: tarmac with a planted strip along the footway] in world decimetres, a point inside each building; and data/ground_forecourts.json.gz: [plot, [canopies]] of the petrol stations, metres."""
import json,gzip,os,sys,collections
import pyarrow.parquet as pq, shapely
from shapely.strtree import STRtree
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); O=json.load(open(ROOT+'/data/terrain.json'))['origin']
FOOD={'restaurant','cafe','fast_food','pub','bar','bank','pharmacy','post_office','library','bureau_de_change','cinema','theatre','nightclub','ice_cream','gambling'}
TAR={'fuel','car_wash','fire_station','ambulance_station','hospital','bus_station','vehicle_inspection'}; TSHOP={'car','car_repair','tyres','car_parts','motorcycle','trade','builders_merchant'}
OFF={'estate_agent','employment_agency','travel_agent','government','coworking'}; BF={'retail','commercial','office','hotel','train_station','civic','public','library','supermarket','pub','kiosk'}; BT={'industrial','warehouse','bus_garage','fire_station','hospital'}
HOME={'house','semidetached_house','detached','bungalow','terrace','garage','shed','houseboat'}
def main(pois,blds):
    P=pq.read_table(pois).to_pylist(); B=pq.read_table(blds,columns=['building','geometry']).to_pylist(); W=lambda g:shapely.transform(shapely.from_wkb(g),lambda a:(a-[O['lon'],O['lat']])*[O['mPerDegLon'],O['mPerDegLat']])
    G=[W(b['geometry']) for b in B]; T=STRtree(G); K={}
    for i,b in enumerate(B):
        t=b['building']
        if t in('office','commercial'): K[i]=2
        elif t in BF: K[i]=0
        elif t in BT: K[i]=1
    for r in P:
        a,s,o=r['amenity'],r['shop'],r['office']; k=1 if a in TAR or s in TSHOP else 0 if a in FOOD or s and s not in('no',) or o in OFF else None
        if k is None: continue
        g=W(r['geometry']).centroid; j=T.query_nearest(g,max_distance=4)
        if not len(j): continue
        j=min(j,key=lambda i:G[i].area)
        if B[j]['building'] in HOME and k==0 and a!='pub': continue         # a business in somebody's home
        if k or K.get(j,2)==2: K[j]=k
    out=sorted([round(p.x*10),round(p.y*10),k] for i,k in K.items() for p in[G[i].representative_point()]); d=json.dumps(out,separators=(',',':')).encode()
    with open(ROOT+'/data/ground_fronts.json.gz','wb') as f: f.write(gzip.compress(d,9,mtime=0))
    print(len(out),collections.Counter(k for *_,k in out))
    R=[G[i] for i,b in enumerate(B) if b['building'] in('roof','canopy')]; F=[W(r['geometry']) for r in P if r['amenity']=='fuel']; o=[]        # petrol stations: the mapped plot, or eight metres round the canopy where the map has only a point
    for g in F:
        c=[q for q in R if q.distance(g)<3]
        if g.geom_type=='MultiPolygon': g=max(g.geoms,key=lambda q:q.area)
        if g.geom_type!='Polygon':
            if not c: continue
            g=c[0].buffer(8,join_style='mitre')
        if any(shapely.Polygon(q[0]).intersection(g).area>.5*g.area for q in o): continue
        z=lambda q:[(round(x,1),round(y,1)) for x,y in q.exterior.coords]; o.append([z(g),[z(q) for q in c if q.geom_type=='Polygon']])
    with open(ROOT+'/data/ground_forecourts.json.gz','wb') as f: f.write(gzip.compress(json.dumps(o,separators=(',',':')).encode(),9,mtime=0))
    print(len(o),'petrol stations')
if __name__=='__main__': main(*sys.argv[1:3])

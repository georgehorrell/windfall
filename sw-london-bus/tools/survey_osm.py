"""Mapped facts along the R68 (150 m each side of both directions): what stands where in the real street.
  python3 tools/survey_osm.py fetch <raw dir>     one Overpass query at a time (raw answers are cached outside the repo) + listed buildings
  python3 tools/survey_osm.py build <raw dir>     writes data/survey/osm_r68.json.gz and data/survey/net_diffs.json
Sources: OpenStreetMap (ODbL 1.0) through overpass.private.coffee; National Heritage List for England points, Historic England (OGL v3).
Formats and id scheme: data/survey/README.md."""
import sys,os,json,gzip,math,time,re,urllib.request,urllib.parse,urllib.error,collections
import numpy as np, shapely, shapely.ops
from shapely.geometry import LineString,Point,Polygon
from shapely.strtree import STRtree
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA='game-map-survey/1.0'; OVERPASS='https://overpass.private.coffee/api/interpreter'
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
def post(url,data,tries=7):
    wait=90
    for k in range(tries):
        try:
            q=urllib.request.Request(url,urllib.parse.urlencode(data).encode(),{'User-Agent':UA})
            return urllib.request.urlopen(q,timeout=100).read()
        except urllib.error.HTTPError as e:
            if e.code not in (429,502,503,504): raise
            why=e.code; wait=max(wait,int(e.headers.get('Retry-After') or 0) if (e.headers.get('Retry-After') or '').isdigit() else 0)
        except (TimeoutError,urllib.error.URLError,ConnectionError) as e: why=e
        print(time.strftime('%H:%M:%S'),'no answer (%s), waiting %d s'%(why,wait),flush=True); time.sleep(wait); wait=min(900,wait*2)
    raise SystemExit('service busy, stopped: '+url)
def fetch(raw):
    os.makedirs(raw,exist_ok=True); I,Out=routes()
    # the way out differs from the way in only in places: query it where it leaves the first corridor
    extra=Out.difference(I.buffer(12)); jobs=[]
    n=math.ceil(I.length/PIECE)
    for k in range(n): jobs.append(('in%d'%k,shapely.ops.substring(I,I.length*k/n,I.length*(k+1)/n)))
    for k,g in enumerate(g for g in getattr(extra,'geoms',[extra]) if g.length>20): jobs.append(('out%d'%k,g))
    for name,g in jobs:
        p=os.path.join(raw,name+'.json')
        if os.path.exists(p): continue
        # a plain box is by far the cheapest search for the server; the corridor itself is cut out in build
        x0,y0,x1,y1=g.buffer(WIDE+6).bounds; bb='%.6f,%.6f,%.6f,%.6f'%(ll(x0,y0)+ll(x1,y1))
        q=f'[out:json][timeout:60][bbox:{bb}];(node(if:count_tags()>0);way;rel[type~"^(multipolygon|building)$"];);out body geom;'
        for k in range(8):
            b=post(OVERPASS,{'data':q})
            if b[:1]==b'{' and not (j:=json.loads(b)).get('remark'): break
            print(name,'busy, waiting',b[:1]==b'{' and j.get('remark'),flush=True); time.sleep(45*(k+1))
        else: raise SystemExit('service busy, stopped')
        open(p,'wb').write(b); print(name,len(j['elements']),len(b),j['osm3s']['timestamp_osm_base'],flush=True); time.sleep(15)
    p=os.path.join(raw,'nhle.json')
    if not os.path.exists(p):
        x0,y0,x1,y1=I.union(Out).buffer(WIDE).bounds; a,b=ll(x0,y0),ll(x1,y1)
        d=post(NHLE+'/query',{'f':'geojson','where':'1=1','geometry':'%f,%f,%f,%f'%(a[1],a[0],b[1],b[0]),'geometryType':'esriGeometryEnvelope','inSR':4326,'outSR':4326,'outFields':'*'})
        j=json.loads(d); print('nhle',len(j['features']),j.get('exceededTransferLimit') or j.get('properties'),j['features'][0]['properties']); open(p,'wb').write(d)
if __name__=='__main__':
    dict(fetch=fetch,build=lambda r:build(r))[sys.argv[1]](sys.argv[2])

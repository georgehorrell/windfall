"""Puts the true river banks at Teddington Lock into the ground bake's inputs. The 20 m survey grid lost the lock cut, both islands' far channel and the bank heights.
usage: python3 tools/riverside_river_ground.py [laser folder]    then: python3 tools/ground_bake.py 1_-1 1_0 1_1 2_-1 2_0 3_-1 3_0
Edits tools/ground_river.json (outline, two water levels parted by weir, islands and lock gates) and game/data/terrain.i16.gz (bank heights, only within reach of the water and away from the bus routes).
Run after ground_terrain.py, which rewrites both files. A second run is harmless: it only firms up the blend at the edges, by 0.35 m at most. The islands themselves are drawn by game/world/riverside_river.js, so the water runs on beneath them."""
import sys,os,json,gzip
import numpy as np, shapely
from shapely.geometry import Polygon,LineString,box
from scipy import ndimage as nd
from scipy.spatial import cKDTree
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); P=lambda f:os.path.join(R,f); S=sys.argv[1] if len(sys.argv)>1 else '/tmp/claude-0/s/457095916408/scratchpad/riverside/data'
B=json.load(gzip.open(P('game/assets/riverside_river.json.gz'))); near=np.array(B['near']).reshape(-1,3)/100; far=np.array(B['far']).reshape(-1,3)/100
r=json.load(open(P('tools/ground_river.json'))); xy=lambda a:np.array(a,float).reshape(-1,2)/10
bx=box(338,-140,895,300); new=Polygon(np.r_[near[:,:2],far[::-1,:2]]).buffer(0).intersection(bx)
old=[Polygon(xy(p[0]),[xy(h) for h in p[1:]]).buffer(0) for p in r['polys']]; k=[i for i,p in enumerate(old) if p.intersects(bx)]
u=shapely.union_all([p for i,p in enumerate(old) if i in k]).difference(bx).union(new).buffer(.3).buffer(-.3); q=[p for p in shapely.get_parts(u) if p.area>2000]
dm=lambda ring:[int(round(c*10)) for pt in ring.coords[:-1] for c in pt]
r['polys']=[p for i,p in enumerate(r['polys']) if i not in k]+[[dm(g) for g in[p.exterior,*p.interiors]] for p in q]
# levels: held water north and east of lock gates, islands and weir, the tideway below them
div=[(493,152.6),(488.8,145.4),(484,129),(481,122),(497,103),(530,86),(600,57),(660,36),(682.7,37.5),(778,1),(790,-1),(799,-14),(821,-33),(843,-52),(850,-64),(841,-91),(831,-109),(831,-135)]   # a few metres above the weir, so the step in the water mesh hides under its walkway
tide=Polygon(div+[(300,-135),(300,310),(330,262)]); old_c=np.array(r['centre'])/10; ok=~shapely.contains_xy(box(300,-140,905,310),old_c[:,0],old_c[:,1])
g=np.array([(x,y) for x in np.arange(304,905,6.) for y in np.arange(-130,300,6.) if new.buffer(14).contains(shapely.Point(x,y))]); lv=np.where(shapely.contains_xy(tide,g[:,0],g[:,1]),3.87,4.18)
r['centre']=[c for c,o in zip(r['centre'],ok) if o]+[[int(round(v*10)) for v in p] for p in g]; r['level']=[c for c,o in zip(r['level'],ok) if o]+[float(v) for v in lv]
json.dump(r,open(P('tools/ground_river.json'),'w'),separators=(',',':'))
# heights
m=json.load(open(P('game/data/terrain.json'))); W,H,X0,Y1,st=m['width'],m['height'],m['x0'],m['y1'],m['step']; Z=np.frombuffer(gzip.open(P('game/data/terrain.i16.gz')).read(),'<i2').reshape(H,W).copy()
D=np.load(S+'/heights_mOD.npz')['dtm']; D=nd.gaussian_filter(nd.median_filter(D,7),4)
yy,xx=np.mgrid[0:H,0:W]; x=X0+st*xx; y=Y1-st*yy; w=(x>=330)&(x<=900)&(y>=-130)&(y<=320); j,i=np.where(w); px,py=x[w],y[w]
las=nd.map_coordinates(D,[(500-py)*2-.5,(px-250)*2-.5],order=1,mode='nearest'); pts=shapely.points(px,py); wet=shapely.contains(new,pts); dn=shapely.distance(LineString(near[:,:2]),pts); df=shapely.distance(LineString(far[:,:2]),pts)
kd=cKDTree(np.r_[near[:,:2],far[:,:2]]); res=lambda L:np.array([L.interpolate(s).coords[0] for s in np.arange(0,L.length,2)]); bn,bf=res(LineString(near)),res(LineString(far)); bank=np.r_[bn,bf]; dd,ii=cKDTree(bank[:,:2]).query(np.c_[px,py]); zb=bank[ii,2]-.12
# the slipway is already a road polygon on the ground: let it fall to the river under the concrete that the module lays on it
SL=np.array([(542.9,-35.3,5.42),(547.7,-31,5.2),(550.8,-28.7,4.92),(557,-21.2,4.0),(563.3,-13.8,2.95),(566,-10.6,2.4)]); sl=LineString(SL[:,:2]); su=np.array([sl.project(shapely.Point(p)) for p in SL[:,:2]]); q0=shapely.line_locate_point(sl,pts); slip=(shapely.distance(sl,pts)<13)&(q0>9)
zb=np.where(slip,np.interp(q0,su,SL[:,2])-.45,zb); wet=wet|slip
z0=Z[j,i]*m['scale']; goal=np.where(wet,zb,np.where(dd<9,zb,np.clip(las,zb-1.2,zb+2.5))); rt=[LineString(xy(a['line'])) for a in json.load(gzip.open(P('data/routes.json.gz')))['routes' if False else slice(None)]] if False else [LineString(xy(a['line'])) for a in json.load(gzip.open(P('data/routes.json.gz')))]
dr=np.min([shapely.distance(l,pts) for l in rt],axis=0); inland=np.where(wet,0,np.minimum(dn,df)); a=np.clip((dr-45)/30,0,1)*np.where(df<dn,np.clip((150-inland)/60,0,1),np.clip((34-inland)/16,0,1))
z=z0*(1-a)+goal*a; Z[j,i]=np.round(z/m['scale'])
with gzip.GzipFile(P('game/data/terrain.i16.gz'),'wb',9,mtime=0) as f: f.write(Z.astype('<i2').tobytes())
print(len(q),'river outline(s) here; terrain points moved',int((abs(z-z0)>.05).sum()),'largest',round(float(abs(z-z0).max()),2))

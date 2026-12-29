"""Teddington Lock riverside: bakes banks, islands and tree crowns from the open laser survey (Environment Agency, OGL) into game/assets/riverside_river.json.gz.
usage: python3 tools/riverside_river_bake.py [folder with heights_mOD.npz and osm_riverside.json]
Out, world metres in cm: near, far = bank lines [x, y, z top]; land = {name: [vertices x, y, z, kind] , [triangles], [outline x, y, z]}; trees = [x dm, y dm, height dm, 0 tree | 1 shrub]."""
import sys,os,json,gzip
import numpy as np, shapely, contourpy
from shapely.geometry import Polygon,Point,LineString,box
from scipy import ndimage as nd
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); S=sys.argv[1] if len(sys.argv)>1 else '/tmp/claude-0/s/457095916408/scratchpad/riverside/data'
Z=np.load(S+'/heights_mOD.npz'); D=Z['dtm']; F=np.fmax(np.fmax(Z['h12'],Z['h18']),Z['h23'])
X0,Y1=250.,500.
def at(A,x,y): return nd.map_coordinates(A,[(Y1-np.asarray(y,float))*2-.5,(np.asarray(x,float)-X0)*2-.5],order=1,mode='nearest')
Ds=nd.gaussian_filter(nd.median_filter(D,5),1)
gx=X0+(np.arange(D.shape[1])+.5)/2; gy=Y1-(np.arange(D.shape[0])+.5)/2
# ---- outlines
G=nd.gaussian_filter(np.clip(D,3,6),1.2)
ps,of=contourpy.contour_generator(gx,gy,G,fill_type='OuterOffset').filled(4.75,99)
P=[Polygon(p[o[0]:o[1]],[p[o[i]:o[i+1]] for i in range(1,len(o)-1)]).buffer(0) for p,o in zip(ps,of) if o[1]-o[0]>8]
def pick(x,y): return next(p for p in P if p.contains(Point(x,y)))
isl=pick(620,46); lock=pick(400,190); far=pick(560,130)
solid=lambda p,t:Polygon(max(shapely.get_parts(p),key=lambda q:q.area).exterior).simplify(t)
isl=solid(isl,.35); lock=solid(lock.buffer(-1.5).buffer(1.5),.35)
# the pier between the launch lock and the river, and the stone apron with the rollers: from the map outlines
pier=Polygon([(419,147),(421,149.6),(424,150),(431,146.1),(451.5,136.4),(454.6,134.2),(481.1,122.6),(484,125.2),(486.6,124.4),(488,119),(486,115),(470,121.6),(449,132.4),(436,133.6),(425,139)])
apron=Polygon([(470,118),(486,114),(497,106),(505.5,99.5),(505,97.6),(498,98.4),(491,100.6),(479,105),(472,112)])
def zs(x,y,name):
    z=at(Ds,x,y)
    if name=='pier': z=np.full(len(z),5.72)
    elif name=='apron': 
        d=shapely.distance(LineString([(486,114),(505.5,99.5)]),shapely.points(x,y)); z=6.5-np.clip(d-2.,0,9)*.3
    elif name=='lock': z=np.clip(z,5.3,6.1)
    else: z=np.clip(z,4.5,7.2)
    return z
def kind(x,y,name):
    if name=='pier': return 5
    if name=='apron': return 13
    if name=='island': return 9 if shapely.distance(isl.exterior,Point(x,y))>1.1 else 10
    # lock island: paved round the office and by the launch lock, lawn elsewhere
    a=Polygon([(425,166),(450,149),(486,130),(504,128),(500,140),(489,146),(470,151),(455,157),(452,167),(441,174),(432,172)])
    return 5 if a.contains(Point(x,y)) else 8
def mesh(poly,name,step):
    V=[];K={};T=[];b=poly.bounds
    # near the edge the exact outline, inside a grid
    def vid(x,y):
        k=(round(x,2),round(y,2))
        if k not in K: K[k]=len(V); V.append(k)
        return K[k]
    for i in np.arange(b[0]//step*step,b[2],step):
        for j in np.arange(b[1]//step*step,b[3],step):
            c=poly.intersection(box(i,j,i+step,j+step))
            for g in shapely.get_parts(c):
                if g.geom_type!='Polygon' or g.area<.01: continue
                for t in shapely.get_parts(shapely.constrained_delaunay_triangles(g)):
                    q=np.array(t.exterior.coords)[:3]
                    if (q[1,0]-q[0,0])*(q[2,1]-q[0,1])-(q[1,1]-q[0,1])*(q[2,0]-q[0,0])<0: q=q[::-1]
                    k=kind(*q.mean(0),name); T.append([vid(*p) for p in q]+[k])
    v=np.array(V); z=zs(v[:,0],v[:,1],name); r=np.array(poly.exterior.coords)[:-1]
    if poly.exterior.is_ccw is False: r=r[::-1]
    # finer rows so that walls follow
    rz=zs(r[:,0],r[:,1],name); print(name,len(v),'vertices',len(T),'triangles',len(r),'outline')
    return dict(v=[int(round(c*100)) for p,h in zip(v,z) for c in(*p,h)],t=[int(c) for t in T for c in t],o=[int(round(c*100)) for p,h in zip(r,rz) for c in(*p,h)])
land={n:mesh(p,n,s) for n,p,s in(('island',isl,6.),('lock',lock,10.),('pier',pier,12.),('apron',apron,4.))}
# ---- banks, west to east. The far one as surveyed, the near one tidied by hand where buildings and slip confuse the ground model
ex=np.array(shapely.get_parts(far)[0].exterior.coords); mask=(ex[:,0]>322)&(ex[:,0]<905)
line=[]; 
for x in np.arange(326,904,1.):                       # lowest edge of the far land at every metre
    c=shapely.intersection(far,LineString([(x,-60),(x,300)])); 
    if c.is_empty: continue
    line.append((x,min(g.bounds[1] for g in shapely.get_parts(c))))
line=np.array(line); lim=np.interp(line[:,0],[326,490,500,545,605,700,800,904],[262,146,142,124,95,55,10,-33]); line[:,1]=np.maximum(line[:,1],lim)
line[:,1]=nd.median_filter(line[:,1],9); fb=LineString(line).simplify(.4); fp=np.array(fb.coords)
nb=np.array([(338,114),(352,104),(372,90),(378,83),(392,80),(412,70),(436,57),(446,50),(460,46),(476,38.5),(492,30.5),(506,23),(516,16.5),(524,9.5),(525,3),(528.5,-1.5),(536.5,-12),(538,-19),(545.5,-21.5),(551,-27),(560,-28),(568,-30),(576,-35),(583,-35.5),(587,-30),(597,-28.6),(610,-31.4),(625,-36.5),(650,-46.5),(680,-58),(705,-68),(722,-77),(740,-85),(760,-92),(790,-100),(815,-108),(850,-113),(900,-113)],float)
def inland(L,left,d):
    L=np.asarray(L);t=np.gradient(L,axis=0);t/=np.hypot(*t.T)[:,None];n=np.c_[-t[:,1],t[:,0]]*(1 if left else -1);return L+n*d
q=inland(fp,True,3.);fz=np.clip(nd.median_filter(at(Ds,q[:,0],q[:,1]),3),5.4,7.4)
q=inland(nb,False,4.);nz=np.clip(at(Ds,q[:,0],q[:,1]),5.0,6.2);print('near z',np.round(nz,1));print('far',len(fp),np.round(fz,1))
# ---- trees: crown tops over the bare ground, tallest first, spaced by their size
C=np.nan_to_num(F-D,nan=0.); C[C>28]=0; Cs=nd.gaussian_filter(nd.grey_opening(C,(3,3)),1.5)
xx,yy=np.meshgrid(gx,gy); farline=np.interp(xx,fp[:,0],fp[:,1])
belt=(yy>farline+6)&(yy<farline+85)&(xx>322)&(xx<902); inIsl=shapely.contains_xy(isl.buffer(-1),xx,yy); lk=shapely.contains_xy(lock,xx,yy)&(np.hypot(xx-447,yy-161)>9)
keep=belt|inIsl|lk
for x,y,r in((449,203,11),(415,231,10),(616,106,5.5),(604,54,5),(620,118,4)): keep&=np.hypot(xx-x,yy-y)>r
Cs[~keep]=0; pk=(Cs==nd.maximum_filter(Cs,7))&(Cs>3.2); j,i=np.where(pk); o=np.argsort(-Cs[j,i]); T=[]; pts=np.zeros((0,3)); rg=np.random.default_rng(7)
for k in o:
    x,y,h=gx[i[k]],gy[j[k]],float(C[max(0,j[k]-2):j[k]+3,i[k]-2:i[k]+3].max()); r=.2*h+.9
    if len(pts) and (np.hypot(pts[:,0]-x,pts[:,1]-y)<r+pts[:,2]*.32).any(): continue
    pts=np.r_[pts,[[x,y,r]]]; T.append((x,y,h,0))
# crowns that merge leave no top of their own: fill the canopy where no tree stands near
from scipy.spatial import cKDTree
jj,ii=np.where((nd.gaussian_filter(np.where(keep,C,0),1.5)>5)); o=rg.permutation(len(jj)); cellw={}
def near(x,y,r):
    for a in range(int(x//8)-1,int(x//8)+2):
        for b in range(int(y//8)-1,int(y//8)+2):
            for u,v,w in cellw.get((a,b),()):
                if (u-x)**2+(v-y)**2<max(r,w)**2: return True
    return False
for x,y,h,_ in T: cellw.setdefault((int(x//8),int(y//8)),[]).append((x,y,3.6+.08*h))
for k in o:
    x,y=gx[ii[k]],gy[jj[k]]; w=inIsl[jj[k],ii[k]]; r=4.0 if w else 5.4
    if near(x,y,r): continue
    h=float(np.clip(C[max(0,jj[k]-3):jj[k]+4,ii[k]-3:ii[k]+4].max(),4,24)); T.append((x,y,h,0)); cellw.setdefault((int(x//8),int(y//8)),[]).append((x,y,r))
# the survey flew when many crowns were thin: close the canopy on the island and along the towpath as the photos show it
H0=np.array([t[:3] for t in T]); tk=cKDTree(H0[:,:2])
def fill(poly,r,lo,hi):
    b=poly.bounds
    for _ in range(int(poly.area/(r*r)*9)):
        x,y=rg.uniform(b[0],b[2]),rg.uniform(b[1],b[3])
        if not poly.contains(Point(x,y)) or near(x,y,r): continue
        d,i=tk.query([x,y]); h=float(np.clip(H0[i,2]*rg.uniform(.78,1.0),lo,hi)); T.append((x,y,h,0)); cellw.setdefault((int(x//8),int(y//8)),[]).append((x,y,r))
clear=shapely.union_all([Point(x,y).buffer(r) for x,y,r in((449,203,16),(415,231,15),(616,106,6.5),(604,54,7.5),(620,118,5),(676,34,17))]+[LineString([(660,32),(679,30),(700,22)]).buffer(6)]+[LineString([SBx for SBx in((590,30),(599,56))]).buffer(3.4),LineString([(601,60),(612,92)]).buffer(3)])
fill(isl.buffer(-1.6).difference(clear),4.2,8,20); fl=LineString(fp); belt2=shapely.intersection(fl.buffer(48,single_sided=True),box(330,-60,900,330)).difference(fl.buffer(9.5)).difference(clear); fill(belt2,5.8,8,21)
print(len(T),'trees; island',sum(inIsl[int((Y1-t[1])*2),int((t[0]-X0)*2)] for t in T))
# undergrowth along the island's rim and at the foot of the wood behind the towpath
e=max(shapely.get_parts(isl.buffer(-1.8)),key=lambda q:q.area).exterior
for s in np.arange(0,e.length,2.6):
    p=e.interpolate(s+rg.uniform(-1,1)); 
    if abs(p.x-(579.2+.358*p.y))>3.4 and np.hypot(p.x-605,p.y-55)>8.5: T.append((p.x,p.y,rg.uniform(2.8,6.4),1))
for s in np.arange(0,fb.length,3.2):
    a=fb.interpolate(s); b=fb.interpolate(s+1); t=np.array([b.x-a.x,b.y-a.y]); n=np.array([-t[1],t[0]])/(np.hypot(*t)+1e-9); d=rg.uniform(10.5,15.5); x,y=a.x+n[0]*d,a.y+n[1]*d
    if any(np.hypot(x-u,y-v)<r for u,v,r in((449,203,14),(415,231,13),(616,106,7),(620,118,6))): continue
    T.append((x,y,rg.uniform(2.4,5.6),1))
out=dict(near=[int(round(c*100)) for p,z in zip(nb,nz) for c in(*p,z)],far=[int(round(c*100)) for p,z in zip(fp,fz) for c in(*p,z)],land=land,trees=[int(round(c)) for t in T for c in(t[0]*10,t[1]*10,t[2]*10,t[3])])
f=os.path.join(R,'game/assets/riverside_river.json.gz')
with gzip.GzipFile(f,'wb',9,mtime=0) as g: g.write(json.dumps(out,separators=(',',':')).encode())
print(os.path.getsize(f),'bytes',len(T),'trees and shrubs')

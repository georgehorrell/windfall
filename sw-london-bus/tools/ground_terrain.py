"""Smooths data/terrain (lidar) into game/data/terrain for driving on, and finds the river.
usage: python3 tools/ground_terrain.py [river]  (river: only the water outlines)      Same format as the input. Also writes tools/ground_river.json (water polygons and level, dm).
One sparse least-squares problem on the 20 m grid: stay near the lidar, be smooth, and pass exactly through graded road profiles.
Profiles come from every route line and road link: robustly smoothed, with holes (bridges the lidar stripped out) and embankments bridged over."""
import gzip,json,os
import numpy as np, scipy.sparse as sp
from scipy.sparse.linalg import spsolve,cg
from scipy.linalg import solveh_banded
from scipy import ndimage as nd
R0=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); P=lambda *a:os.path.join(R0,*a)
m=json.load(open(P('data/terrain.json'))); W,HH,X0,Y1=m['width'],m['height'],m['x0'],m['y1']
H=(np.frombuffer(gzip.open(P('data/terrain.i16.gz')).read(),'<i2').reshape(HH,W)*m['scale']).astype(float)
OUTM=dict(m,step=10,width=2*W-1,height=2*HH-1); W0,HH0=W,HH
nodata=nd.binary_opening(H==0,np.ones((5,5)))
def uv(x,y): return np.clip((np.asarray(x)-X0)/20,0,W-1.001),np.clip((Y1-np.asarray(y))/20,0,HH-1.001)
def samp(A,x,y):
    u,v=uv(x,y);i=u.astype(int);j=v.astype(int);a=u-i;b=v-j
    return (A[j,i]*(1-a)+A[j,i+1]*a)*(1-b)+(A[j+1,i]*(1-a)+A[j+1,i+1]*a)*b
# ---- river: grown from a rough hand-traced centreline, level taken from the lidar along it
CL=np.array([(-10,905),(60,880),(110,853),(160,860),(210,905),(270,950),(320,1020),(345,1065),(375,1080),(420,1060),(470,1015),(490,940),(492,830),(508,750),(480,690),(430,655),(385,630),(358,595),(340,530),(380,480),(440,470),(500,445),(530,400),(515,350),(470,315),(430,290),(410,250),(405,205),(440,185),(500,145),(540,85),(580,35),(640,15),(700,45),(725,100),(760,170),(820,195),(870,175),(890,120),(895,50),(940,5),(980,-20),(1060,30)],float)
CL=np.c_[-3400+10*CL[:,0],6500-10*CL[:,1]]
d=np.r_[0,np.cumsum(np.hypot(*np.diff(CL,axis=0).T))]; s=np.arange(0,d[-1],20); cl=np.c_[np.interp(s,d,CL[:,0]),np.interp(s,d,CL[:,1])]
from scipy.spatial import cKDTree
fl=(nd.maximum_filter(H,3)-nd.minimum_filter(H,3)<.12)&(H>.3)&(H<7)&~nodata; lab,n=nd.label(fl); sz=nd.sum(fl,lab,range(n+1)); fl&=sz[lab]>=7; fl&=((H>6.3)&(H<6.6))|((H>4.2)&(H<4.6))|((H>3.6)&(H<4.16))|((H>1.05)&(H<1.8)); j,i=np.where(fl)
dd,k=cKDTree(np.c_[X0+20*i,Y1-20*j]).query(cl); lv=H[j[k],i[k]]; lv=np.interp(s,s[dd<70],lv[dd<70]); lv=nd.median_filter(lv,21)
k=lv>3; lv[k]=np.minimum.accumulate(lv[k])            # above the tide it only runs downhill
yy,xx=np.mgrid[0:HH,0:W]; gx=X0+20*xx; gy=Y1-20*yy
dist,idx=cKDTree(cl).query(np.c_[gx.ravel(),gy.ravel()]); dist=dist.reshape(HH,W); level=lv[idx].reshape(HH,W)
wet=(H<level+.6)&(dist<170)&~nodata
seed=np.zeros_like(wet); a,b=uv(cl[:,0],cl[:,1]); seed[np.round(b).astype(int),np.round(a).astype(int)]=True
seed&=wet; lab,n=nd.label(wet); keep=np.unique(lab[seed]); wet=np.isin(lab,keep[keep>0])
# ---- river polygons, contoured on a 5 m grid from the lidar (not the smoothed grid, which carries the bridge decks)
import contourpy
f=np.where(dist<175,H-level-.6,3.); f[~wet&(f<0)]=.3; f=np.clip(f,-.8,.8); F=nd.gaussian_filter(nd.zoom(f,4,order=1,grid_mode=False),3)
gx=np.linspace(X0,X0+20*(W-1),F.shape[1]); gyv=np.linspace(Y1,Y1-20*(HH-1),F.shape[0])
polys,offs=contourpy.contour_generator(gx,gyv,F,fill_type='OuterOffset').filled(-9,0)
out=[]
from shapely.geometry import Polygon
for p,o in zip(polys,offs):
    r=[p[o[i]:o[i+1]] for i in range(len(o)-1)]; g=Polygon(r[0],[q for q in r[1:] if len(q)>30]).simplify(1.2).buffer(0)
    for g in getattr(g,'geoms',[g]):
        if g.area<6000: continue
        out.append([[int(round(c*10)) for pt in ring.coords[:-1] for c in pt] for ring in[g.exterior,*g.interiors]])
        print('river',int(g.area),[int(v) for v in g.bounds],len(g.interiors))
# level by distance along the centreline, stepped at the locks
json.dump({'units':'dm','polys':out,'centre':[[int(round(v*10)) for v in p] for p in cl[::3]],'level':[round(float(v),2) for v in lv[::3]]},open(P('tools/ground_river.json'),'w'),separators=(',',':'))
import sys
if 'river' in sys.argv: sys.exit()
# from here on a 10 m grid, so that a road and its neighbour 15 m away can sit at different heights
ST=10
up=lambda A,o=1:nd.zoom(A.astype(float),((2*HH0-1)/HH0,(2*W0-1)/W0),order=o,grid_mode=False)
H=up(H); wet=up(wet)>.5; nodata=up(nodata)>.2; W,HH=2*W0-1,2*HH0-1
def uv(x,y): return np.clip((np.asarray(x)-X0)/ST,0,W-1.001),np.clip((Y1-np.asarray(y))/ST,0,HH-1.001)
# ---- roads
D=lambda f:json.load(gzip.open(P('data',f+'.json.gz')))
roads=D('roads'); T=roads['tags']; links={l[0]:l for l in roads['links']}
def resample(p,ds=5):
    p=np.asarray(p,float); q=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; n=max(2,int(round(q[-1]/ds))+1); t=np.linspace(0,q[-1],n)
    x,y=np.interp(t,q,p[:,0]),np.interp(t,q,p[:,1]); hd=np.arctan2(np.gradient(y),np.gradient(x)); return x,y,hd,t
bridge=[]; import shapely
from shapely.geometry import LineString
for l in links.values():
    t=T[l[3]]
    if t.get('bridge') or t.get('name')=='Station Approach' and t.get('synthetic'): 
        if t.get('bridge'): bridge.append(LineString(np.array(l[4]).reshape(-1,2)/10).buffer(7,cap_style='flat'))
BR=shapely.union_all(bridge).buffer(3)
Hs=nd.median_filter(H,5)*.5+H*.5
def profile(x,y,lam=700.,gmax=.065,cap=.5):
    n=len(x); z0=samp(Hs,x,y); w0=np.ones(n)
    if n<6: return z0
    w0[shapely.contains_xy(BR,x,y)]=0
    u,v=uv(x,y); w0[(nd.map_coordinates(wet.astype(float),[v,u],order=1)>.05)]=0
    if w0.sum()<4: return z0
    z=nd.gaussian_filter1d(z0,6,mode='nearest'); wr=np.ones(n)
    ok=w0>0; zl=np.interp(np.arange(n),np.where(ok)[0],nd.median_filter(z0,9)[ok]); gr=nd.maximum_filter1d(abs(np.diff(nd.gaussian_filter1d(zl,8,mode='nearest')))/5,9); gmax=np.clip(gr*1.15,gmax,.125)
    for it in range(14):
        # (z'' penalty) + excess-slope penalty towards the clipped slope
        g=np.diff(z)/5; gc=np.clip(g,-gmax,gmax); wg=np.where(abs(g)>gmax,60.,0.)
        A=np.zeros((3,n)); b=w0*wr*z0
        A[2]=w0*wr+1e-6; b+=1e-6*z0
        for k,c in((0,1.),(1,-2.),(2,1.)): A[2,k:n-2+k]+=lam*c*c
        A[1,1:n-1]+=lam*-2; A[1,2:n]+=lam*-2; A[0,2:]+=lam
        A[2,:-1]+=wg; A[2,1:]+=wg; A[1,1:]-=wg; b[:-1]-=wg*gc*5; b[1:]+=wg*gc*5
        z=solveh_banded(A,b); r=(z-z0)/cap; wr=1/(1+r*r)**1.5
    return z
rows,cols,vals,rhs=[],[],[],[]; nr=0
def add(x,y,z,w):
    global nr
    u,v=uv(x,y);i=u.astype(int);j=v.astype(int);a=u-i;b=v-j;k=np.arange(len(x))+nr;nr+=len(x)
    for dj,di,c in((0,0,(1-a)*(1-b)),(0,1,a*(1-b)),(1,0,(1-a)*b),(1,1,a*b)): rows.append(k);cols.append((j+dj)*W+i+di);vals.append(c*w)
    rhs.append(z*w)
prof=[]
for r in D('routes'):
    x,y,h,t=resample(np.array(r['line']).reshape(-1,2)/10); z=profile(x,y); prof.append((r['route'],r['dir'],x,y,t,z))
    br=shapely.contains_xy(BR,x,y)
    for o in(-8,-4,0,4,8): add(x-np.sin(h)*o,y+np.cos(h)*o,z,np.where(br,12.,5.))
rt=cKDTree(np.concatenate([np.c_[p[2],p[3]] for p in prof])); rz=np.concatenate([p[5] for p in prof])
for l in links.values():
    if T[l[3]].get('synthetic'): continue
    x,y,h,t=resample(np.array(l[4]).reshape(-1,2)/10)
    dd,ii=rt.query(np.c_[x,y]); z=profile(x,y,300.,.09)
    # join side roads to the graded route
    k=np.clip(1-(dd-6)/40,0,1); z=z*(1-k)+rz[ii]*k if T[l[3]].get('layer') is None else z
    o=np.clip((dd-5)/22,.03,1.); w=np.where(shapely.contains_xy(BR,x,y),4.,1.2)*o
    for q in(-3,3): add(x-np.sin(h)*q,y+np.cos(h)*q,z,w)
A=sp.csr_matrix((np.concatenate(vals),(np.concatenate(rows),np.concatenate(cols))),(nr,W*HH)); b=np.concatenate(rhs)
fill=np.where(nodata,np.nan,Hs); ind=nd.distance_transform_edt(nodata,return_distances=False,return_indices=True); fill=nd.gaussian_filter(H[tuple(ind)],8); base=np.where(nodata,fill,Hs)
wd=np.where(nodata,.02,.6); wd[wet]=3; wd=wd.ravel()
def lap(n): return sp.diags([1.,-2.,1.],[0,1,2],shape=(n-2,n))
L1=sp.kron(sp.eye(HH),lap(W)); L2=sp.kron(lap(HH),sp.eye(W)); lam=3.
M=(A.T@A+sp.diags(wd**2)+lam**2*(L1.T@L1+L2.T@L2)).tocsr(); q=A.T@b+wd**2*base.ravel()
z,info=cg(M,q,x0=base.ravel(),rtol=1e-7,maxiter=3000,M=sp.diags(1/M.diagonal())); print('cg',info)
Z=z.reshape(HH,W); gy,gx=np.mgrid[0:HH,0:W]; far=rt.query(np.c_[X0+ST*gx.ravel(),Y1-ST*gy.ravel()])[0].reshape(HH,W)
k=np.clip((far-450)/150,0,1); lowres=nd.zoom(nd.gaussian_filter(Z,8)[::8,::8],(HH/len(Z[::8]),W/len(Z[0,::8])),order=1)[:HH,:W]; Z=Z*(1-k)+lowres*k   # nobody goes there: keep it small
Z=np.round(Z/m['scale']); qf=far>140; Z[qf]=np.round(Z[qf]/3)*3

with gzip.GzipFile(P('game/data/terrain.i16.gz'),'wb',9,mtime=0) as f: f.write(Z.astype('<i2').tobytes())
json.dump(OUTM,open(P('game/data/terrain.json'),'w'),indent=1)
Z=Z*m['scale']
for r,dr,x,y,t,zz in prof:
    a=samp(Z,x,y); g=np.diff(a)/5; k=np.argsort(-abs(g))[:200:40]; c=np.diff(a,2)/25
    print(r,dr,'fit err p99 %.2f max %.2f  grade p95 %.3f max %.3f  curv p99 %.4f'%(np.percentile(abs(a-zz),99),abs(a-zz).max(),np.percentile(abs(g),95),abs(g).max(),np.percentile(abs(c),99)),[(int(t[i]),round(float(g[i]),3)) for i in k])
